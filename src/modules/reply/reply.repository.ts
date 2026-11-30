import type { Db } from "@/infrastructure/database/connection";

/*
 * The operator's edits to the draft reply. Like corrections, they belong to an
 * extraction and are never updated or deleted: going back to the generated draft
 * is a new row without text.
 */

export type ReplyEdit = {
  /** The operator's reply. */
  text: string;
  /** The generated draft the operator was editing when saving. */
  basedOn: string | null;
  createdAt: string;
};

export function saveReplyEdit(db: Db, e: { extractionId: number; text: string | null; basedOn: string | null }): number {
  const result = db
    .prepare("INSERT INTO reply_edits (extraction_id, text, based_on) VALUES (?, ?, ?)")
    .run(e.extractionId, e.text, e.text === null ? null : e.basedOn);
  return Number(result.lastInsertRowid);
}

/** The operator's current reply for an extraction; null if they never edited it, or restored the generated one. */
export function latestReplyEdit(db: Db, extractionId: number): ReplyEdit | null {
  const row = db
    .prepare("SELECT text, based_on, created_at FROM reply_edits WHERE extraction_id = ? ORDER BY id DESC LIMIT 1")
    .get(extractionId) as { text: string | null; based_on: string | null; created_at: string } | undefined;
  if (!row || row.text === null) return null;
  return { text: row.text, basedOn: row.based_on, createdAt: row.created_at };
}
