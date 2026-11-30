import { describe, expect, it } from "vitest";
import { isCorrectionTarget, parseCorrection } from "./correction-input";

describe("parseCorrection", () => {
  it("keeps text values as typed, trimmed", () => {
    expect(parseCorrection("iban", { value: "  IT60 X054 2811 1010 0000 0123 456 " })).toEqual({
      ok: true,
      value: "IT60 X054 2811 1010 0000 0123 456",
    });
  });

  it("removes a value when the operator says it is not in the email", () => {
    expect(parseCorrection("deadline", { clear: true, value: "ignored" })).toEqual({ ok: true, value: null });
  });

  it("refuses an empty value, pointing to the explicit removal", () => {
    expect(parseCorrection("deadline", { value: "  " })).toEqual({ ok: false, error: 'Enter a value, or use "Not in the email".' });
  });

  it("reads amounts written the European or English way, with an optional currency", () => {
    expect(parseCorrection("amount", { value: "1.234,50", currency: "eur" })).toEqual({ ok: true, value: { amount: 1234.5, currency: "EUR" } });
    expect(parseCorrection("refund_amount", { value: "€89.00", currency: "" })).toEqual({ ok: true, value: { amount: 89, currency: null } });
    expect(parseCorrection("amount", { value: "about ninety" })).toMatchObject({ ok: false });
  });

  it("accepts only whole numbers for counts", () => {
    expect(parseCorrection("seats", { value: "12" })).toEqual({ ok: true, value: 12 });
    expect(parseCorrection("team_size", { value: "about 20" })).toMatchObject({ ok: false });
  });

  it("splits account IDs on commas or spaces, without duplicates", () => {
    expect(parseCorrection("account_ids", { value: "ACC-12345, ACC-67890 ACC-12345" })).toEqual({ ok: true, value: ["ACC-12345", "ACC-67890"] });
  });

  it("does not check formats: a wrong IBAN is stored and then flagged by validation", () => {
    expect(parseCorrection("iban", { value: "not an iban" })).toEqual({ ok: true, value: "not an iban" });
  });

  it("accepts only intents from the closed list", () => {
    expect(parseCorrection("intent.primary", { value: "refund_request" })).toEqual({ ok: true, value: "refund_request" });
    expect(parseCorrection("intent.primary", { value: "complaint" })).toMatchObject({ ok: false });
    expect(parseCorrection("intent.secondary", { values: ["cancellation", "cancellation"] })).toEqual({ ok: true, value: ["cancellation"] });
    expect(parseCorrection("intent.secondary", { values: [] })).toEqual({ ok: true, value: [] });
    expect(parseCorrection("intent.secondary", { values: ["complaint"] })).toMatchObject({ ok: false });
  });
});

describe("isCorrectionTarget", () => {
  it("recognises field names and intents, and nothing else", () => {
    expect(isCorrectionTarget("iban")).toBe(true);
    expect(isCorrectionTarget("intent.primary")).toBe(true);
    expect(isCorrectionTarget("password")).toBe(false);
  });
});
