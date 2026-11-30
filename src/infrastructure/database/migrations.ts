/**
 * Database schema, as an ordered list of migrations.
 *
 * The applied version is stored in SQLite's own `PRAGMA user_version`: on open,
 * every migration after that version runs, in order, in a transaction. Never
 * edit a migration that has been released; add a new one instead.
 *
 * Design: nothing is overwritten.
 * - `emails` holds the source text, never modified.
 * - `extractions` gets a new row every time an email is (re)extracted.
 * - `corrections` gets a new row for every operator change.
 * - `reply_edits` gets a new row every time the operator saves the draft reply.
 * The record the operator sees is computed from these (modules/record), so it is
 * always possible to tell what the model said and what the operator changed.
 */
export const MIGRATIONS: readonly string[] = [
  /* 1 */ `
  CREATE TABLE emails (
    id          TEXT PRIMARY KEY,
    subject     TEXT NOT NULL,
    from_name   TEXT NOT NULL,
    from_email  TEXT NOT NULL,
    sent_at     TEXT NOT NULL,
    format      TEXT NOT NULL CHECK (format IN ('text', 'html')),
    body        TEXT NOT NULL,
    imported_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );

  CREATE TABLE extractions (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    email_id        TEXT NOT NULL REFERENCES emails(id),
    created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    provider        TEXT NOT NULL,          -- 'anthropic' | 'replay'
    model           TEXT NOT NULL,
    fingerprint     TEXT NOT NULL,          -- hash of the request (see infrastructure/llm)
    stop_reason     TEXT,
    raw_output      TEXT,                   -- the model's answer, exactly as received
    output_json     TEXT,                   -- parsed output; NULL if it did not match the schema
    error           TEXT,                   -- why there is no parsed output (API error, refusal, invalid JSON…)
    validation_json TEXT,                   -- validation result at extraction time; NULL without output
    record_status   TEXT NOT NULL CHECK (record_status IN ('failed', 'incomplete', 'needs_review', 'ready'))
  );
  CREATE INDEX extractions_by_email ON extractions(email_id, id);

  CREATE TABLE corrections (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    extraction_id INTEGER NOT NULL REFERENCES extractions(id),
    created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    target        TEXT NOT NULL,            -- a field name, or 'intent.primary' / 'intent.secondary'
    value_json    TEXT NOT NULL,            -- the operator's value; JSON null means "not in the email"
    note          TEXT
  );
  CREATE INDEX corrections_by_extraction ON corrections(extraction_id, id);
  `,

  /* 2 */ `
  -- 'set': the operator's value replaces the model's. 'revert': the operator undoes
  -- earlier changes to the target and goes back to the model's value (value_json is null).
  ALTER TABLE corrections ADD COLUMN kind TEXT NOT NULL DEFAULT 'set' CHECK (kind IN ('set', 'revert'));
  `,

  /* 3 */ `
  -- The operator's version of the draft reply, one row per save, never updated.
  CREATE TABLE reply_edits (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    extraction_id INTEGER NOT NULL REFERENCES extractions(id),
    created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    text          TEXT,   -- the operator's reply; NULL means "back to the generated draft"
    based_on      TEXT    -- the generated draft the operator was editing; NULL for a restore
  );
  CREATE INDEX reply_edits_by_extraction ON reply_edits(extraction_id, id);
  `,
];
