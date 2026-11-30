import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_MODEL, RECORDINGS_DIR } from "@/config/env";
import { openDatabase, type Db } from "@/infrastructure/database/connection";
import { createReplayProvider } from "@/infrastructure/llm/replay.provider";
import { seedEmails } from "@/modules/email/email.repository";
import { latestExtraction, listCorrections } from "@/modules/record/record.repository";
import type { AppContext } from "@/workflows/app-context";
import { loadRecord, processEmail } from "@/workflows/process-email";

// The actions run outside a Next.js request here: refresh() is replaced, and the app
// context points to an in-memory database with recorded answers.
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
let ctx: AppContext;
vi.mock("@/workflows/app-context", () => ({ getAppContext: () => ctx }));

const { correctAction, reextractAction, replyAction } = await import("./actions");
const INITIAL = { error: null, savedAt: null };

let db: Db;
beforeEach(async () => {
  db = openDatabase(":memory:");
  seedEmails(db);
  ctx = { db, provider: createReplayProvider(RECORDINGS_DIR), model: DEFAULT_MODEL, mode: "replay" };
  await processEmail(ctx, "gen-003");
});

function form(fields: Record<string, string | string[]>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) for (const v of [value].flat()) data.append(key, v);
  return data;
}
const base = () => ({ emailId: "gen-003", extractionId: String(latestExtraction(db, "gen-003")!.id) });
const corrections = () => listCorrections(db, latestExtraction(db, "gen-003")!.id);

describe("correctAction", () => {
  it("saves a typed value", async () => {
    const state = await correctAction(INITIAL, form({ ...base(), target: "refund_amount", value: "89,00", currency: "eur" }));
    expect(state.error).toBeNull();
    expect(state.savedAt).toEqual(expect.any(Number));
    expect(corrections().map((c) => [c.target, c.value])).toEqual([["refund_amount", { amount: 89, currency: "EUR" }]]);
  });

  it("saves one of the conflicting values found in the email", async () => {
    await correctAction(INITIAL, form({ ...base(), target: "charge_date", alternative: JSON.stringify("2026-02-24") }));
    expect(corrections().map((c) => c.value)).toEqual(["2026-02-24"]);
  });

  it('saves "not in the email" as null', async () => {
    await correctAction(INITIAL, form({ ...base(), target: "current_plan", clear: "1", value: "Business" }));
    expect(corrections().map((c) => c.value)).toEqual([null]);
  });

  it("saves the secondary intents from a multiple select", async () => {
    await correctAction(INITIAL, form({ ...base(), target: "intent.secondary", values: ["cancellation", "billing_issue"] }));
    expect(corrections().map((c) => c.value)).toEqual([["cancellation", "billing_issue"]]);
  });

  it("restores the model's value with a revert", async () => {
    await correctAction(INITIAL, form({ ...base(), target: "current_plan", value: "Pro" }));
    await correctAction(INITIAL, form({ ...base(), target: "current_plan", revert: "1" }));
    expect(corrections().map((c) => [c.kind, c.value])).toEqual([
      ["set", "Pro"],
      ["revert", null],
    ]);
  });

  it("returns errors to the form instead of throwing", async () => {
    expect(await correctAction(INITIAL, form({ ...base(), target: "password", value: "x" }))).toEqual({ error: "Invalid request.", savedAt: null });
    expect((await correctAction(INITIAL, form({ ...base(), target: "seats", value: "a few" }))).error).toMatch(/whole number/);
    expect((await correctAction(INITIAL, form({ ...base(), target: "seats", alternative: '"many"' }))).error).toMatch(/right shape/);
    expect((await correctAction(INITIAL, form({ ...base(), target: "seats", alternative: "{not json" }))).error).toBe("Invalid value.");
    expect((await correctAction(INITIAL, form({ ...base(), extractionId: "999", target: "iban", value: "x" }))).error).toMatch(/extracted again/);
    expect(corrections()).toEqual([]);
  });
});

describe("replyAction", () => {
  it("saves the operator's reply and restores the generated one", async () => {
    expect((await replyAction(INITIAL, form({ ...base(), reply: "Dear Sophie, done." }))).error).toBeNull();
    expect(loadRecord(db, "gen-003").reply).toMatchObject({ text: "Dear Sophie, done.", edited: true });
    await replyAction(INITIAL, form({ ...base(), restore: "1" }));
    expect(loadRecord(db, "gen-003").reply).toMatchObject({ edited: false });
  });

  it("returns errors to the form", async () => {
    expect((await replyAction(INITIAL, form({ ...base(), reply: "  " }))).error).toMatch(/empty/);
    expect((await replyAction(INITIAL, form({ emailId: "gen-003", extractionId: "x", reply: "a" }))).error).toBe("Invalid request.");
    expect((await replyAction(INITIAL, form({ ...base() }))).error).toBe("Invalid request.");
  });
});

describe("reextractAction", () => {
  it("creates a new extraction", async () => {
    const before = latestExtraction(db, "gen-003")!.id;
    await reextractAction(form({ emailId: "gen-003" }));
    expect(latestExtraction(db, "gen-003")!.id).toBeGreaterThan(before);
  });
});
