import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEFAULT_MODEL, RECORDINGS_DIR } from "@/config/env";
import { openDatabase } from "@/infrastructure/database/connection";
import { createReplayProvider } from "@/infrastructure/llm/replay.provider";
import { seedEmails } from "@/modules/email/email.repository";
import { loadRecord, processEmail } from "@/workflows/process-email";
import { compareField, evaluateEmail, ExpectedSetSchema, scoredFields, summarize, type EmailScore } from "./evaluate";

describe("compareField", () => {
  it("tells correct, missed, invented and wrong values apart", () => {
    expect(compareField("invoice_number", "INV-2026-0042", "INV-2026-0042")).toBe("correct");
    expect(compareField("invoice_number", null, null)).toBe("correct_absent");
    expect(compareField("invoice_number", "INV-2026-0042", null)).toBe("missed");
    expect(compareField("invoice_number", null, "INV-2026-0042")).toBe("invented");
    expect(compareField("invoice_number", "INV-2026-0042", "INV-2026-0043")).toBe("wrong");
  });

  it("compares by kind: amounts with currency, account lists as sets, names in full or in part", () => {
    expect(compareField("amount", { amount: 89, currency: "EUR" }, { amount: 89.0, currency: "EUR" })).toBe("correct");
    expect(compareField("amount", { amount: 89, currency: "EUR" }, { amount: 89, currency: null })).toBe("wrong");
    expect(compareField("account_ids", ["ACC-1", "ACC-2"], ["ACC-2", "ACC-1"])).toBe("correct");
    expect(compareField("account_ids", null, [])).toBe("correct_absent");
    expect(compareField("customer_name", "Sophie Delvane", "Sophie")).toBe("correct");
    expect(compareField("requested_plan", "Pro", "pro")).toBe("correct");
    expect(compareField("requested_plan", "Pro", "Business")).toBe("wrong");
  });
});

describe("scoredFields", () => {
  it("scores the labelled fields and those of the expected intent, minus ignored ones", () => {
    const fields = scoredFields({ id: "x", intent: { primary: "cancellation", secondary: [] }, fields: { iban: "X" }, ignore: ["deadline"] });
    expect(fields).toEqual(expect.arrayContaining(["customer_name", "account_ids", "effective_date", "iban"]));
    expect(fields).not.toContain("deadline");
    expect(fields).not.toContain("seats");
  });
});

describe("evaluation of the recorded answers (regression)", () => {
  it("does not get worse than the measured baseline (see data/expected/evaluation.md)", async () => {
    const expected = ExpectedSetSchema.parse(JSON.parse(readFileSync("data/expected/expected-extractions.json", "utf8")));
    const db = openDatabase(":memory:");
    seedEmails(db);
    const deps = { db, provider: createReplayProvider(RECORDINGS_DIR), model: DEFAULT_MODEL };
    const scores: EmailScore[] = [];
    for (const e of expected.emails) {
      await processEmail(deps, e.id);
      const { record } = loadRecord(db, e.id);
      scores.push(evaluateEmail(e, record?.output ?? null, record?.validation ?? null));
    }
    const s = summarize(scores);

    expect(s.failed).toBe(0);
    expect(s.intent.clearCorrect / s.intent.clearTotal).toBeGreaterThanOrEqual(0.9);
    // A wrong value must never pass unflagged; invented values may not grow.
    expect(s.errors.wrong - s.errors.wrongFlagged).toBe(0);
    expect(s.errors.invented).toBeLessThanOrEqual(3);
    expect(s.errors.invented - s.errors.inventedFlagged).toBeLessThanOrEqual(1);
    expect(s.fields.missed).toBeLessThanOrEqual(3);
  });
});
