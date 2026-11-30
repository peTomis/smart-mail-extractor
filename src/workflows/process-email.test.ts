import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_MODEL, RECORDINGS_DIR } from "@/config/env";
import { openDatabase, type Db } from "@/infrastructure/database/connection";
import { createReplayProvider } from "@/infrastructure/llm/replay.provider";
import { seedEmails } from "@/modules/email/email.repository";
import { addCorrection, latestExtraction } from "@/modules/record/record.repository";
import { correctRecord, loadRecord, processEmail, processUnprocessed, saveReply, type PipelineDeps } from "./process-email";

let db: Db;
let deps: PipelineDeps;
beforeEach(() => {
  db = openDatabase(":memory:");
  seedEmails(db);
  deps = { db, provider: createReplayProvider(RECORDINGS_DIR), model: DEFAULT_MODEL };
});

describe("processEmail (Replay mode, recorded answers)", () => {
  it("runs the whole pipeline and saves the extraction (gen-003: duplicate payment, corrected date)", async () => {
    const { record } = await processEmail(deps, "gen-003");
    expect(record?.output?.intent.primary).toBe("refund_request");
    expect(record?.output?.fields.charge_date.value).toBe("2026-02-26");
    expect(record?.validation?.fields.charge_date.status).toBe("contradictory");
    expect(latestExtraction(db, "gen-003")).toMatchObject({ provider: "replay", model: DEFAULT_MODEL, error: null });
  });

  it("reports problems of the email itself, found before the LLM (gen-006: invalid sender)", async () => {
    const { ingestionIssues } = await processEmail(deps, "gen-006");
    expect(ingestionIssues.map((i) => i.code)).toEqual(["invalid_sender_address"]);
  });

  it("saves a failed extraction instead of throwing, and shows it as a failed record", async () => {
    const emptyDir = mkdtempSync(join(tmpdir(), "no-recordings-"));
    const { record } = await processEmail({ ...deps, provider: createReplayProvider(emptyDir) }, "gen-001");
    expect(record?.status).toBe("failed");
    expect(record?.extraction.error).toMatch(/No recorded answer/);
    expect(latestExtraction(db, "gen-001")?.output).toBeNull();
  });

  it("rejects an email id that does not exist", async () => {
    await expect(processEmail(deps, "gen-999")).rejects.toThrow(/Unknown email "gen-999"/);
  });
});

describe("loadRecord", () => {
  it("has no record for an email never extracted", () => {
    expect(loadRecord(db, "gen-001").record).toBeNull();
  });

  it("returns the latest message and the quoted history separately (gen-003)", () => {
    const r = loadRecord(db, "gen-003");
    expect(r.latestMessage).toContain("It was definitely the 26th of February");
    expect(r.quotedHistory).toContain("24/02/2026");
  });

  it("applies the operator's corrections on top of the latest extraction", async () => {
    await processEmail(deps, "gen-003");
    const extraction = latestExtraction(db, "gen-003")!;
    addCorrection(db, { extractionId: extraction.id, target: "charge_date", value: "2026-02-26" });

    const { record } = loadRecord(db, "gen-003");
    expect(record?.origins.charge_date).toBe("operator");
    expect(record?.validation?.fields.charge_date.status).toBe("valid");
  });

  it("returns a draft reply that follows the operator's edits", async () => {
    await processEmail(deps, "gen-005"); // cancellation without an account ID
    expect(loadRecord(db, "gen-005").reply).toMatchObject({ kind: "reply", edited: false, text: expect.stringContaining("Tallyo account ID") });
    addCorrection(db, { extractionId: latestExtraction(db, "gen-005")!.id, target: "account_ids", value: ["ACC-12345"] });
    expect(loadRecord(db, "gen-005").reply).toMatchObject({ kind: "reply", text: expect.not.stringContaining("Tallyo account ID") });
  });

  it("starts a new extraction without the corrections made on the previous one", async () => {
    await processEmail(deps, "gen-003");
    addCorrection(db, { extractionId: latestExtraction(db, "gen-003")!.id, target: "charge_date", value: "2026-02-26" });
    const { record } = await processEmail(deps, "gen-003");
    expect(record?.origins).toEqual({});
  });
});

describe("processUnprocessed", () => {
  it("extracts every sample email from the recordings once, with no failures", async () => {
    expect(await processUnprocessed(deps)).toEqual({ processed: 300, failed: 0 });
    expect(await processUnprocessed(deps)).toEqual({ processed: 0, failed: 0 });
  });
});

describe("correctRecord", () => {
  it("saves a correction on the extraction the operator saw", async () => {
    await processEmail(deps, "gen-003");
    const extractionId = latestExtraction(db, "gen-003")!.id;
    expect(correctRecord(db, { emailId: "gen-003", extractionId, target: "iban", value: "DE89370400440532013000" })).toEqual({ ok: true });
    expect(loadRecord(db, "gen-003").record?.output?.fields.iban.value).toBe("DE89370400440532013000");
  });

  it("refuses a correction made on an extraction that is no longer the latest", async () => {
    await processEmail(deps, "gen-003");
    const seen = latestExtraction(db, "gen-003")!.id;
    await processEmail(deps, "gen-003");
    expect(correctRecord(db, { emailId: "gen-003", extractionId: seen, target: "iban", value: "x" })).toMatchObject({ ok: false });
  });

  it("refuses a correction on a failed extraction or an email never extracted", async () => {
    expect(correctRecord(db, { emailId: "gen-001", extractionId: 1, target: "iban", value: "x" })).toMatchObject({ ok: false });
    const emptyDir = mkdtempSync(join(tmpdir(), "no-recordings-"));
    await processEmail({ ...deps, provider: createReplayProvider(emptyDir) }, "gen-001");
    const extractionId = latestExtraction(db, "gen-001")!.id;
    expect(correctRecord(db, { emailId: "gen-001", extractionId, target: "iban", value: "x" })).toMatchObject({ ok: false });
  });

  it("still validates the value's shape (a count must be a number)", async () => {
    await processEmail(deps, "gen-004");
    const extractionId = latestExtraction(db, "gen-004")!.id;
    expect(() => correctRecord(db, { emailId: "gen-004", extractionId, target: "team_size", value: "many" })).toThrow();
  });
});

describe("saveReply", () => {
  const extractionOf = (id: string) => latestExtraction(db, id)!.id;

  it("keeps the operator's reply, and the generated draft next to it", async () => {
    await processEmail(deps, "gen-003");
    expect(saveReply(db, { emailId: "gen-003", extractionId: extractionOf("gen-003"), text: "Dear Sophie, refund on its way." })).toEqual({ ok: true });
    expect(loadRecord(db, "gen-003").reply).toMatchObject({
      text: "Dear Sophie, refund on its way.",
      edited: true,
      generatedChanged: false,
      generated: expect.stringContaining("refund request"),
    });
  });

  it("keeps the operator's reply when a correction changes the generated draft, and flags it", async () => {
    await processEmail(deps, "gen-005"); // the draft asks for the missing account ID
    saveReply(db, { emailId: "gen-005", extractionId: extractionOf("gen-005"), text: "My reply" });
    correctRecord(db, { emailId: "gen-005", extractionId: extractionOf("gen-005"), target: "account_ids", value: ["ACC-12345"] });
    expect(loadRecord(db, "gen-005").reply).toMatchObject({ text: "My reply", edited: true, generatedChanged: true });
  });

  it("goes back to the generated draft", async () => {
    await processEmail(deps, "gen-003");
    saveReply(db, { emailId: "gen-003", extractionId: extractionOf("gen-003"), text: "Mine" });
    saveReply(db, { emailId: "gen-003", extractionId: extractionOf("gen-003"), text: null });
    expect(loadRecord(db, "gen-003").reply).toMatchObject({ edited: false, text: expect.stringContaining("Hello") });
  });

  it("refuses an empty reply, a stale page and an email never extracted", async () => {
    expect(saveReply(db, { emailId: "gen-001", extractionId: 1, text: "x" })).toMatchObject({ ok: false });
    await processEmail(deps, "gen-003");
    const seen = extractionOf("gen-003");
    expect(saveReply(db, { emailId: "gen-003", extractionId: seen, text: "   " })).toMatchObject({ ok: false });
    await processEmail(deps, "gen-003");
    expect(saveReply(db, { emailId: "gen-003", extractionId: seen, text: "late" })).toMatchObject({ ok: false });
  });

  it("starts a new extraction from the generated draft: edits stay with the previous one", async () => {
    await processEmail(deps, "gen-003");
    saveReply(db, { emailId: "gen-003", extractionId: extractionOf("gen-003"), text: "Mine" });
    await processEmail(deps, "gen-003");
    expect(loadRecord(db, "gen-003").reply).toMatchObject({ edited: false });
  });
});
