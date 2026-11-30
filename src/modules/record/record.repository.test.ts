import { beforeEach, describe, expect, it } from "vitest";
import { openDatabase, type Db } from "@/infrastructure/database/connection";
import { seedEmails } from "@/modules/email/email.repository";
import {
  addCorrection,
  latestExtraction,
  latestStatuses,
  listCorrections,
  saveExtraction,
  type NewExtraction,
} from "./record.repository";

let db: Db;
beforeEach(() => {
  db = openDatabase(":memory:");
  seedEmails(db);
});

const failed = (emailId: string): NewExtraction => ({
  emailId,
  provider: "replay",
  model: "claude-sonnet-5-5",
  fingerprint: "abc",
  stopReason: "refusal",
  rawOutput: null,
  output: null,
  error: "The model declined the request.",
  validation: null,
  recordStatus: "failed",
});

describe("record repository", () => {
  it("stores an extraction and reads it back", () => {
    const id = saveExtraction(db, failed("gen-001"));
    expect(latestExtraction(db, "gen-001")).toMatchObject({ id, emailId: "gen-001", output: null, error: "The model declined the request." });
    expect(latestExtraction(db, "gen-002")).toBeNull();
  });

  it("keeps earlier extractions and returns the latest one", () => {
    saveExtraction(db, failed("gen-001"));
    const second = saveExtraction(db, { ...failed("gen-001"), fingerprint: "def" });
    expect(latestExtraction(db, "gen-001")?.id).toBe(second);
    expect((db.prepare("SELECT COUNT(*) AS n FROM extractions").get() as { n: number }).n).toBe(2);
  });

  it("returns the latest status of every extracted email", () => {
    saveExtraction(db, failed("gen-001"));
    saveExtraction(db, { ...failed("gen-001"), recordStatus: "ready" });
    saveExtraction(db, failed("gen-002"));
    expect(latestStatuses(db)).toEqual(new Map([["gen-001", "ready"], ["gen-002", "failed"]]));
  });

  it("appends corrections in order and never overwrites them", () => {
    const extractionId = saveExtraction(db, failed("gen-001"));
    addCorrection(db, { extractionId, target: "iban", value: "DE89370400440532013001" });
    addCorrection(db, { extractionId, target: "iban", value: "DE89370400440532013000", note: "typo in the email" });
    expect(listCorrections(db, extractionId).map((c) => [c.target, c.value, c.note])).toEqual([
      ["iban", "DE89370400440532013001", null],
      ["iban", "DE89370400440532013000", "typo in the email"],
    ]);
  });

  it("stores a revert as a new correction with no value, keeping the history", () => {
    const extractionId = saveExtraction(db, failed("gen-001"));
    addCorrection(db, { extractionId, target: "iban", value: "DE89370400440532013000" });
    addCorrection(db, { extractionId, target: "iban", value: "ignored", kind: "revert" });
    expect(listCorrections(db, extractionId).map((c) => [c.kind, c.target, c.value])).toEqual([
      ["set", "iban", "DE89370400440532013000"],
      ["revert", "iban", null],
    ]);
  });

  it("rejects a correction with the wrong shape or an unknown target", () => {
    const extractionId = saveExtraction(db, failed("gen-001"));
    expect(() => addCorrection(db, { extractionId, target: "seats", value: "twelve" })).toThrow();
    expect(() => addCorrection(db, { extractionId, target: "colour" as never, value: "red" })).toThrow(/Unknown correction target/);
  });
});
