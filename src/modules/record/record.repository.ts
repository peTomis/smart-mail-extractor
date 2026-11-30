import type { Db } from "@/infrastructure/database/connection";
import { ExtractionOutputSchema, type ExtractionOutput } from "@/modules/extraction/extraction.schema";
import type { ValidationResult } from "@/modules/validation/validate-extraction";
import {
  CORRECTION_TARGETS,
  correctionValueSchema,
  type Correction,
  type CorrectionKind,
  type CorrectionTarget,
  type RecordStatus,
  type StoredExtraction,
} from "./record";

export type NewExtraction = {
  emailId: string;
  provider: string;
  model: string;
  fingerprint: string;
  stopReason: string | null;
  rawOutput: string | null;
  output: ExtractionOutput | null;
  error: string | null;
  validation: ValidationResult | null;
  recordStatus: RecordStatus;
};

/** Stores a new extraction. Earlier extractions of the same email are kept. */
export function saveExtraction(db: Db, e: NewExtraction): number {
  const result = db
    .prepare(
      `INSERT INTO extractions
         (email_id, provider, model, fingerprint, stop_reason, raw_output, output_json, error, validation_json, record_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      e.emailId,
      e.provider,
      e.model,
      e.fingerprint,
      e.stopReason,
      e.rawOutput,
      e.output ? JSON.stringify(e.output) : null,
      e.error,
      e.validation ? JSON.stringify(e.validation) : null,
      e.recordStatus,
    );
  return Number(result.lastInsertRowid);
}

type ExtractionRow = {
  id: number;
  email_id: string;
  created_at: string;
  provider: string;
  model: string;
  fingerprint: string;
  stop_reason: string | null;
  raw_output: string | null;
  output_json: string | null;
  error: string | null;
};

function toExtraction(row: ExtractionRow): StoredExtraction {
  return {
    id: row.id,
    emailId: row.email_id,
    createdAt: row.created_at,
    provider: row.provider,
    model: row.model,
    fingerprint: row.fingerprint,
    stopReason: row.stop_reason,
    rawOutput: row.raw_output,
    // stored output was validated before saving; parse again so a schema change is noticed
    output: row.output_json ? ExtractionOutputSchema.parse(JSON.parse(row.output_json)) : null,
    error: row.error,
  };
}

export function latestExtraction(db: Db, emailId: string): StoredExtraction | null {
  const row = db
    .prepare("SELECT * FROM extractions WHERE email_id = ? ORDER BY id DESC LIMIT 1")
    .get(emailId) as ExtractionRow | undefined;
  return row ? toExtraction(row) : null;
}

/** Latest record status per email, for the inbox list. Emails never extracted are absent. */
export function latestStatuses(db: Db): Map<string, RecordStatus> {
  const rows = db
    .prepare(
      `SELECT e.email_id, e.record_status FROM extractions e
       WHERE e.id = (SELECT MAX(id) FROM extractions WHERE email_id = e.email_id)`,
    )
    .all() as { email_id: string; record_status: RecordStatus }[];
  return new Map(rows.map((r) => [r.email_id, r.record_status]));
}

/**
 * Stores an operator correction. Corrections are never updated or deleted: undoing
 * one is a new "revert" correction, which carries no value.
 */
export function addCorrection(
  db: Db,
  c: { extractionId: number; target: CorrectionTarget; value: unknown; note?: string | null; kind?: CorrectionKind },
): number {
  if (!CORRECTION_TARGETS.includes(c.target)) throw new Error(`Unknown correction target "${c.target}".`);
  const kind = c.kind ?? "set";
  const value = kind === "revert" ? null : correctionValueSchema(c.target).parse(c.value);
  const result = db
    .prepare("INSERT INTO corrections (extraction_id, kind, target, value_json, note) VALUES (?, ?, ?, ?, ?)")
    .run(c.extractionId, kind, c.target, JSON.stringify(value), c.note ?? null);
  return Number(result.lastInsertRowid);
}

export function listCorrections(db: Db, extractionId: number): Correction[] {
  const rows = db
    .prepare("SELECT * FROM corrections WHERE extraction_id = ? ORDER BY id")
    .all(extractionId) as {
    id: number;
    extraction_id: number;
    created_at: string;
    kind: CorrectionKind;
    target: CorrectionTarget;
    value_json: string;
    note: string | null;
  }[];
  return rows.map((r) => ({
    id: r.id,
    extractionId: r.extraction_id,
    createdAt: r.created_at,
    kind: r.kind,
    target: r.target,
    value: JSON.parse(r.value_json),
    note: r.note,
  }));
}
