import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_MODEL, RECORDINGS_DIR } from "@/config/env";
import { openDatabase, type Db } from "@/infrastructure/database/connection";
import { createReplayProvider } from "@/infrastructure/llm/replay.provider";
import { seedEmails } from "@/modules/email/email.repository";
import { latestExtraction } from "@/modules/record/record.repository";
import { filterInbox, loadInbox, paginate } from "./inbox";
import { correctRecord, type PipelineDeps } from "./process-email";

let db: Db;
let deps: PipelineDeps;
beforeEach(() => {
  db = openDatabase(":memory:");
  seedEmails(db);
  deps = { db, provider: createReplayProvider(RECORDINGS_DIR), model: DEFAULT_MODEL };
});

describe("loadInbox", () => {
  it("in Replay mode, extracts every email from the recordings and lists them all", async () => {
    const items = await loadInbox({ ...deps, mode: "replay" });
    expect(items).toHaveLength(300);
    expect(items.filter((i) => i.status === "not_extracted")).toEqual([]);
    expect(items.find((i) => i.id === "gen-003")).toMatchObject({ primaryIntent: "refund_request", status: "needs_review" });
  });

  it("in LLM mode, extracts nothing by itself (every extraction is a paid call)", async () => {
    const items = await loadInbox({ ...deps, mode: "llm" });
    expect(items.every((i) => i.status === "not_extracted" && i.primaryIntent === null)).toBe(true);
  });

  it("filters by several statuses and several intents; an empty list means all", async () => {
    const all = await loadInbox({ ...deps, mode: "replay" });
    expect(filterInbox(all, {})).toHaveLength(300);
    expect(filterInbox(all, { statuses: [], intents: [] })).toHaveLength(300);

    const open = filterInbox(all, { statuses: ["incomplete", "needs_review"] });
    expect(open.length).toBe(all.filter((i) => i.status === "incomplete" || i.status === "needs_review").length);

    const money = filterInbox(all, { intents: ["refund_request", "billing_issue"] });
    expect(money.length).toBeGreaterThan(0);
    expect(money.every((i) => i.primaryIntent === "refund_request" || i.primaryIntent === "billing_issue")).toBe(true);

    const both = filterInbox(all, { statuses: ["incomplete"], intents: ["billing_issue"] });
    expect(both.every((i) => i.status === "incomplete" && i.primaryIntent === "billing_issue")).toBe(true);
  });

  it("searches sender, subject and text; every word must match, in any case", async () => {
    const all = await loadInbox({ ...deps, mode: "replay" });
    expect(filterInbox(all, { query: "gen-205" }).map((i) => i.id)).toEqual(["gen-205"]); // id
    expect(filterInbox(all, { query: "delvane" }).map((i) => i.id)).toContain("gen-003"); // sender name
    expect(filterInbox(all, { query: "example.net" }).length).toBeGreaterThan(0); // sender address
    expect(filterInbox(all, { query: "INV-2026-0042" }).map((i) => i.id)).toContain("gen-001"); // subject
    expect(filterInbox(all, { query: "definitely 26th" }).map((i) => i.id)).toEqual(["gen-003"]); // text, two words
    expect(filterInbox(all, { query: "definitely nonexistentword" })).toEqual([]);
    expect(filterInbox(all, { query: "   " })).toHaveLength(300);
  });

  it("searches the text of HTML emails, not their markup", async () => {
    const all = await loadInbox({ ...deps, mode: "replay" });
    expect(filterInbox(all, { query: "<p>" })).toEqual([]);
    expect(filterInbox(all, { query: "Funding code" }).map((i) => i.id)).toContain("gen-025");
  });

  it("combines the search with the status and intent filters", async () => {
    const all = await loadInbox({ ...deps, mode: "replay" });
    expect(filterInbox(all, { query: "refund", intents: ["refund_request"] }).every((i) => i.primaryIntent === "refund_request")).toBe(true);
  });

  it("shows a correction in the list at once: the status comes from the record, not from the extraction", async () => {
    await loadInbox({ ...deps, mode: "replay" });
    const extractionId = latestExtraction(db, "gen-003")!.id;
    correctRecord(db, { emailId: "gen-003", extractionId, target: "charge_date", value: "2026-02-26" });
    const items = await loadInbox({ ...deps, mode: "replay" });
    expect(items.find((i) => i.id === "gen-003")?.status).toBe("ready");
  });
});

describe("paginate", () => {
  const items = Array.from({ length: 23 }, (_, i) => i + 1);

  it("returns the requested page with its position", () => {
    expect(paginate(items, 1, 10)).toEqual({ rows: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], page: 1, pages: 3, from: 1, to: 10, total: 23 });
    expect(paginate(items, 3, 10)).toMatchObject({ rows: [21, 22, 23], page: 3, from: 21, to: 23 });
  });

  it("clamps a page out of range instead of showing nothing", () => {
    expect(paginate(items, 9, 10).page).toBe(3);
    expect(paginate(items, 0, 10).page).toBe(1);
    expect(paginate(items, Number.NaN, 10).page).toBe(1);
  });

  it("has one empty page when nothing matches", () => {
    expect(paginate([], 1, 10)).toEqual({ rows: [], page: 1, pages: 1, from: 0, to: 0, total: 0 });
  });
});
