import { readFileSync } from "node:fs";
import type { Db } from "@/infrastructure/database/connection";
import { EmailListSchema, EmailSchema, type Email } from "./email.schema";

export const DATASET_PATH = "data/generated/incoming-email.json";

/** Inserts emails; an email already present is left untouched (the source text is never modified). */
export function insertEmails(db: Db, emails: readonly Email[]): number {
  const insert = db.prepare(
    `INSERT OR IGNORE INTO emails (id, subject, from_name, from_email, sent_at, format, body)
     VALUES (@id, @subject, @from_name, @from_email, @sent_at, @format, @body)`,
  );
  return db.transaction(() => emails.reduce((n, email) => n + insert.run(email).changes, 0))();
}

export function listEmails(db: Db): Email[] {
  const rows = db.prepare("SELECT id, subject, from_name, from_email, sent_at, format, body FROM emails ORDER BY id").all();
  return EmailListSchema.parse(rows);
}

export function getEmail(db: Db, id: string): Email | null {
  const row = db.prepare("SELECT id, subject, from_name, from_email, sent_at, format, body FROM emails WHERE id = ?").get(id);
  return row ? EmailSchema.parse(row) : null;
}

/** Loads the sample dataset into an empty database. Returns how many emails were inserted. */
export function seedEmails(db: Db, path: string = DATASET_PATH): number {
  const count = db.prepare("SELECT COUNT(*) AS n FROM emails").get() as { n: number };
  if (count.n > 0) return 0;
  // The path is a parameter, so the bundler cannot tell which file it is and would
  // trace the whole project into the server build; the dataset is read at runtime.
  return insertEmails(db, EmailListSchema.parse(JSON.parse(readFileSync(/*turbopackIgnore: true*/ path, "utf8"))));
}
