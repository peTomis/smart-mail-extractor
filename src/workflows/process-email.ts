import type { Db } from "@/infrastructure/database/connection";
import type { LlmProvider } from "@/infrastructure/llm/types";
import { getEmail, listEmails } from "@/modules/email/email.repository";
import type { Email } from "@/modules/email/email.schema";
import { groundingText, ingest, type IngestedEmail, type IngestionIssue } from "@/modules/email/ingest";
import { extract } from "@/modules/extraction/extract";
import { buildRecord, type BuiltRecord } from "@/modules/record/record";
import { draftReply } from "@/modules/reply/draft-reply";
import { latestReplyEdit, saveReplyEdit } from "@/modules/reply/reply.repository";
import { resolveReply, type ReplyView } from "@/modules/reply/resolve-reply";
import type { CorrectionKind, CorrectionTarget } from "@/modules/record/record";
import { addCorrection, latestExtraction, latestStatuses, listCorrections, saveExtraction } from "@/modules/record/record.repository";
import { validateExtraction, type ValidationContext } from "@/modules/validation/validate-extraction";

/*
 * The pipeline, top to bottom. This is the only place that knows every step:
 *
 *   email (database) → ingestion → extraction (LLM or replay) → validation → saved extraction
 *
 * and, to show it, saved extraction + operator corrections → record.
 *
 * The provider is passed in, so the same code runs in LLM mode, in Replay mode and
 * in tests. Nothing here throws for a bad answer from the model: a failed
 * extraction is saved like any other and shows up as a "failed" record.
 */

export type PipelineDeps = { db: Db; provider: LlmProvider; model: string };

/** What the operator sees for one email. */
export type EmailRecord = {
  email: Email;
  /** The new text of the email, and the earlier messages it quotes (null if none). */
  latestMessage: string;
  quotedHistory: string | null;
  /** Problems found in the email itself (e.g. an invalid sender address), before any LLM. */
  ingestionIssues: IngestionIssue[];
  /** The latest extraction with corrections applied; null if the email was never extracted. */
  record: BuiltRecord | null;
  /**
   * The reply: the operator's text if they edited it, otherwise the draft generated
   * from the record (which follows the operator's corrections).
   */
  reply: ReplyView;
};

/** Validation checks values against the text the model saw: subject, sender and body. */
function validationContext(ingested: IngestedEmail): ValidationContext {
  return { sentAt: ingested.email.sent_at, sourceText: groundingText(ingested), senderName: ingested.email.from_name };
}

function loadEmail(db: Db, emailId: string): Email {
  const email = getEmail(db, emailId);
  if (!email) throw new Error(`Unknown email "${emailId}".`);
  return email;
}

/**
 * Extracts one email and saves the result as a new extraction. Earlier extractions
 * are kept; corrections belong to the extraction they were made on, so a new
 * extraction starts without them.
 */
export async function processEmail(deps: PipelineDeps, emailId: string): Promise<EmailRecord> {
  const { db, provider, model } = deps;
  const ingested = ingest(loadEmail(db, emailId));

  const attempt = await extract(ingested, provider, model);
  const validation = attempt.output ? validateExtraction(attempt.output, validationContext(ingested)) : null;

  saveExtraction(db, {
    emailId,
    provider: attempt.provider,
    model: attempt.model,
    fingerprint: attempt.fingerprint,
    stopReason: attempt.stopReason,
    rawOutput: attempt.rawOutput,
    output: attempt.output,
    error: attempt.error,
    validation,
    recordStatus: validation ? validation.status : "failed",
  });

  return loadRecord(db, emailId);
}

/** The email, its ingestion issues and its current record (latest extraction + corrections). */
export function loadRecord(db: Db, emailId: string): EmailRecord {
  const ingested = ingest(loadEmail(db, emailId));
  const extraction = latestExtraction(db, emailId);
  const record = extraction ? buildRecord(extraction, listCorrections(db, extraction.id), validationContext(ingested)) : null;
  return {
    email: ingested.email,
    latestMessage: ingested.latestMessage,
    quotedHistory: ingested.quotedHistory,
    ingestionIssues: ingested.issues,
    record,
    reply: resolveReply(draftReply(record, ingested.email), extraction ? latestReplyEdit(db, extraction.id) : null),
  };
}

const MAX_REPLY_LENGTH = 20_000;

/**
 * Saves the operator's version of the reply, or goes back to the generated draft
 * (`text: null`). The generated draft it was based on is recomputed here, never taken
 * from the caller, so "the draft changed since you edited it" can be trusted.
 */
export function saveReply(
  db: Db,
  r: { emailId: string; extractionId: number; text: string | null },
): { ok: true } | { ok: false; error: string } {
  const extraction = latestExtraction(db, r.emailId);
  if (!extraction) return { ok: false, error: "This email has no extraction yet." };
  if (extraction.id !== r.extractionId) {
    return { ok: false, error: "The email was extracted again since this page was loaded. Reload it and edit the new reply." };
  }
  if (r.text !== null) {
    if (r.text.trim() === "") return { ok: false, error: "The reply is empty. Use \"Restore generated draft\" to go back to it." };
    if (r.text.length > MAX_REPLY_LENGTH) return { ok: false, error: `The reply is too long (over ${MAX_REPLY_LENGTH} characters).` };
  }
  const { record, email } = loadRecord(db, r.emailId);
  const generated = draftReply(record, email);
  saveReplyEdit(db, { extractionId: extraction.id, text: r.text, basedOn: generated.kind === "draft" ? generated.text : null });
  return { ok: true };
}

/**
 * Saves an operator correction on the email's latest extraction. The caller says
 * which extraction it saw: if the email was re-extracted meanwhile, the correction
 * is refused rather than applied to an output the operator has not seen.
 */
export function correctRecord(
  db: Db,
  c: { emailId: string; extractionId: number; target: CorrectionTarget; value: unknown; note?: string | null; kind?: CorrectionKind },
): { ok: true } | { ok: false; error: string } {
  const extraction = latestExtraction(db, c.emailId);
  if (!extraction) return { ok: false, error: "This email has no extraction to correct." };
  if (extraction.id !== c.extractionId) {
    return { ok: false, error: "The email was extracted again since this page was loaded. Reload it and correct the new extraction." };
  }
  if (extraction.output === null) return { ok: false, error: "The extraction failed: there is nothing to correct. Extract the email again." };
  addCorrection(db, { extractionId: extraction.id, target: c.target, value: c.value, note: c.note, kind: c.kind });
  return { ok: true };
}

/**
 * Extracts every email that has never been extracted, one at a time. In Replay mode
 * this fills the inbox from the recordings in a moment; in LLM mode every email is
 * a paid API call.
 */
export async function processUnprocessed(deps: PipelineDeps): Promise<{ processed: number; failed: number }> {
  const done = latestStatuses(deps.db);
  const pending = listEmails(deps.db).filter((email) => !done.has(email.id));

  let failed = 0;
  for (const email of pending) {
    const { record } = await processEmail(deps, email.id);
    if (record?.status === "failed") failed++;
  }
  return { processed: pending.length, failed };
}
