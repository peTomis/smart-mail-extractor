import { beforeEach, describe, expect, it } from "vitest";
import { openDatabase, type Db } from "@/infrastructure/database/connection";
import { seedEmails } from "@/modules/email/email.repository";
import { saveExtraction } from "@/modules/record/record.repository";
import { latestReplyEdit, saveReplyEdit } from "./reply.repository";

let db: Db;
let extractionId: number;
beforeEach(() => {
  db = openDatabase(":memory:");
  seedEmails(db);
  extractionId = saveExtraction(db, {
    emailId: "gen-001",
    provider: "replay",
    model: "m",
    fingerprint: "f",
    stopReason: "end_turn",
    rawOutput: null,
    output: null,
    error: null,
    validation: null,
    recordStatus: "failed",
  });
});

describe("reply repository", () => {
  it("has no edit until the operator saves one", () => {
    expect(latestReplyEdit(db, extractionId)).toBeNull();
  });

  it("returns the latest saved reply with the draft it was based on", () => {
    saveReplyEdit(db, { extractionId, text: "First", basedOn: "Generated" });
    saveReplyEdit(db, { extractionId, text: "Second", basedOn: "Generated" });
    expect(latestReplyEdit(db, extractionId)).toMatchObject({ text: "Second", basedOn: "Generated" });
  });

  it("goes back to the generated draft with a row without text, keeping the history", () => {
    saveReplyEdit(db, { extractionId, text: "Mine", basedOn: "Generated" });
    saveReplyEdit(db, { extractionId, text: null, basedOn: "ignored" });
    expect(latestReplyEdit(db, extractionId)).toBeNull();
    expect((db.prepare("SELECT COUNT(*) AS n FROM reply_edits").get() as { n: number }).n).toBe(2);
  });
});
