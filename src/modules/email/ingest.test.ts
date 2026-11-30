import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EmailListSchema, type Email } from "./email.schema";
import { groundingText, ingest } from "./ingest";

const emails = EmailListSchema.parse(JSON.parse(readFileSync("data/generated/incoming-email.json", "utf8")));
const ingested = emails.map(ingest);
const byId = (id: string) => ingested.find((r) => r.email.id === id)!;

const base: Email = {
  id: "t-1",
  subject: "s",
  from_name: "A",
  from_email: "a@example.com",
  sent_at: "2026-03-14T09:12:00+01:00",
  format: "text",
  body: "Hello",
};

describe("ingest", () => {
  it("flags an invalid sender address without changing it", () => {
    const result = ingest({ ...base, from_email: "camille.rost enne@example.fr" });
    expect(result.issues.map((i) => i.code)).toEqual(["invalid_sender_address"]);
    expect(result.email.from_email).toBe("camille.rost enne@example.fr");
  });

  it("flags an empty body", () => {
    expect(ingest({ ...base, body: "   " }).issues.map((i) => i.code)).toEqual(["empty_body"]);
  });

  it("flags an email with only quoted text", () => {
    expect(ingest({ ...base, body: "> old message" }).issues.map((i) => i.code)).toEqual(["empty_latest_message"]);
  });

  it("converts HTML bodies to text", () => {
    expect(ingest({ ...base, format: "html", body: "<p>A</p><p>B</p>" }).text).toBe("A\nB");
  });
});

describe("ingest on the dataset", () => {
  it("flags exactly the three invalid sender addresses documented in data/generated/README.md", () => {
    const flagged = ingested.filter((r) => r.issues.some((i) => i.code === "invalid_sender_address"));
    expect(flagged.map((r) => r.email.id)).toEqual(["gen-006", "gen-061", "gen-267"]);
  });

  it("leaves every email with some new text", () => {
    expect(ingested.filter((r) => r.latestMessage === "").map((r) => r.email.id)).toEqual([]);
  });

  it("finds the quoted history in every email that contains a reply header", () => {
    const withHeader = ingested.filter((r) => /(wrote|replied|a écrit)\s*:\s*$/im.test(r.text));
    expect(withHeader.filter((r) => r.quotedHistory === null).map((r) => r.email.id)).toEqual([]);
  });

  it("separates the latest message from the quoted history (gen-003)", () => {
    const r = byId("gen-003");
    expect(r.latestMessage).toContain("It was definitely the 26th of February");
    expect(r.latestMessage).not.toContain("24/02/2026");
    expect(r.quotedHistory).toContain("one successful payment on 24/02/2026");
  });

  it("keeps a forwarded invoice in the latest message (gen-152)", () => {
    const r = byId("gen-152");
    expect(r.quotedHistory).toBeNull();
    expect(r.latestMessage).toContain("Dear Dresval Engineering");
  });

  it("keeps HTML table columns readable (gen-025)", () => {
    expect(byId("gen-025").text).toContain("Funding code | Dropdown | Yes");
  });
});

describe("groundingText", () => {
  it("contains the subject, the sender and the body, as shown to the model", () => {
    const text = groundingText(ingest({ ...base, subject: "Invoice INV-2026-0042", body: "Please reissue it." }));
    expect(text).toContain("Subject: Invoice INV-2026-0042");
    expect(text).toContain("From: A <a@example.com>");
    expect(text).toContain("Please reissue it.");
  });
});
