import type { Intent } from "@/modules/extraction/extraction.schema";
import { listEmails } from "@/modules/email/email.repository";
import type { RecordStatus } from "@/modules/record/record";
import { loadRecord, processUnprocessed, type PipelineDeps } from "./process-email";
import type { RunMode } from "@/config/env";

/*
 * The inbox: one line per email with its current record status.
 *
 * The status is computed from the record (latest extraction + corrections), not
 * read from the status saved at extraction time, so a correction shows up in the
 * list immediately. For a few hundred emails this takes milliseconds.
 */

/** Same as the status badge's: a record status, or "not_extracted". */
export type InboxStatus = RecordStatus | "not_extracted";

export type InboxItem = {
  id: string;
  fromName: string;
  fromEmail: string;
  subject: string;
  sentAt: string;
  status: InboxStatus;
  primaryIntent: Intent | null;
  summary: string | null;
  /** The email's text (HTML converted, quoted history included), for the search. */
  text: string;
};

/**
 * Each list allows any of its values; an empty or missing list means "all".
 * `query`: every word must appear in the id, sender, subject, summary or text (case-insensitive).
 */
export type InboxFilter = { query?: string; statuses?: readonly InboxStatus[]; intents?: readonly Intent[] };

/**
 * Every email with its current status. In Replay mode, emails never extracted are
 * extracted first, from the recordings: this is what fills the inbox on first
 * start. In LLM mode nothing is extracted automatically, since every extraction is
 * a paid API call.
 */
export async function loadInbox(deps: PipelineDeps & { mode: RunMode }): Promise<InboxItem[]> {
  if (deps.mode === "replay") await processUnprocessed(deps);

  return listEmails(deps.db).map((email): InboxItem => {
    const { record, latestMessage, quotedHistory } = loadRecord(deps.db, email.id);
    return {
      id: email.id,
      fromName: email.from_name,
      fromEmail: email.from_email,
      subject: email.subject,
      sentAt: email.sent_at,
      status: record ? record.status : "not_extracted",
      primaryIntent: record?.output?.intent.primary ?? null,
      summary: record?.output?.summary ?? null,
      text: quotedHistory ? `${latestMessage}\n${quotedHistory}` : latestMessage,
    };
  });
}

export function filterInbox(items: readonly InboxItem[], filter: InboxFilter): InboxItem[] {
  const { query = "", statuses = [], intents = [] } = filter;
  const words = query.toLowerCase().split(/\s+/).filter((w) => w !== "");
  return items.filter((item) => {
    if (statuses.length > 0 && !statuses.includes(item.status)) return false;
    if (intents.length > 0 && (item.primaryIntent === null || !intents.includes(item.primaryIntent))) return false;
    if (words.length === 0) return true;
    const haystack = [item.id, item.fromName, item.fromEmail, item.subject, item.summary ?? "", item.text].join("\n").toLowerCase();
    return words.every((w) => haystack.includes(w));
  });
}

export type Page<T> = {
  rows: T[];
  /** 1-based; clamped into range, so a page past the end shows the last one. */
  page: number;
  pages: number;
  /** 1-based positions of the first and last row shown (0 and 0 when there are none). */
  from: number;
  to: number;
  total: number;
};

export function paginate<T>(items: readonly T[], page: number, size: number): Page<T> {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(Math.max(1, Math.floor(page) || 1), pages);
  const start = (current - 1) * size;
  const rows = items.slice(start, start + size);
  return { rows, page: current, pages, from: rows.length > 0 ? start + 1 : 0, to: start + rows.length, total: items.length };
}
