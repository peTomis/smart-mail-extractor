import { describe, expect, it } from "vitest";
import { valueInQuoteIssues, isGrounded, quoteIssues } from "./grounding";

const email = "Hello,\nI paid  €49 yesterday.\nAccount ACC-73018.";

describe("grounding", () => {
  it("finds a quote that appears in the email", () => {
    expect(isGrounded("I paid €49 yesterday.", email)).toBe(true);
  });

  it("ignores whitespace differences (line breaks, repeated spaces)", () => {
    expect(isGrounded("€49 yesterday. Account ACC-73018", email)).toBe(true);
  });

  it("does not ignore changes to letters, case or punctuation", () => {
    expect(isGrounded("i paid €49 yesterday", email)).toBe(false);
    expect(isGrounded("I paid 49 € yesterday", email)).toBe(false);
  });

  it("rejects an empty quote", () => {
    expect(isGrounded("   ", email)).toBe(false);
  });

  it("reports an invented quote as an error, and says nothing when there is no quote", () => {
    expect(quoteIssues("Account ACC-99999", email).map((i) => i.code)).toEqual(["quote_not_in_email"]);
    expect(quoteIssues(null, email)).toEqual([]);
  });
});

describe("valueInQuoteIssues", () => {
  it("accepts an identifier that appears in its quote, ignoring case, spaces and punctuation", () => {
    expect(valueInQuoteIssues("INV-2026-0941", "Invoice: INV-2026-0941")).toEqual([]);
    expect(valueInQuoteIssues("ACC-58307", "customer account acc 58307")).toEqual([]);
    expect(valueInQuoteIssues("IT60X0542811101000000123456", "IBAN: IT60 X054 2811 1010 0000 0123 456")).toEqual([]);
  });

  it("flags a value that differs from its genuine quote", () => {
    expect(valueInQuoteIssues("INV-2026-0942", "Invoice: INV-2026-0941").map((i) => i.code)).toEqual(["value_not_in_quote"]);
  });

  it("leaves a value without a quote to the other checks", () => {
    expect(valueInQuoteIssues("INV-2026-0942", null)).toEqual([]);
  });
});
