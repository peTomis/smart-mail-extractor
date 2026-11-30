import { describe, expect, it } from "vitest";
import { countInQuoteIssues, findCounts, isGrounded, quoteIssues, valueInQuoteIssues } from "./grounding";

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

describe("findCounts", () => {
  it("reads whole numbers in words as complete expressions", () => {
    expect(findCounts("We need sixteen seats.")).toEqual([16]);
    expect(findCounts("We need twenty-five seats.")).toEqual([25]);
    expect(findCounts("twenty five users, or thirty")).toEqual([25, 30]);
    expect(findCounts("someone, nobody, often")).toEqual([]);
  });

  it("reads whole digit groups, with thousands separators, but not decimals, identifiers or dates", () => {
    expect(findCounts("150 seats and 1.200 people")).toEqual([150, 1200]);
    expect(findCounts("ACC-58307, INV-2026-0941, 12/03/2026, 15,5 hours")).toEqual([]);
  });
});

describe("countInQuoteIssues", () => {
  it("rejects a number that only appears inside a longer one, in words or digits", () => {
    expect(countInQuoteIssues(6, "We need sixteen seats.").map((i) => i.code)).toEqual(["value_not_in_quote"]);
    expect(countInQuoteIssues(5, "We need twenty-five seats.").map((i) => i.code)).toEqual(["value_not_in_quote"]);
    expect(countInQuoteIssues(15, "We need 150 seats.").map((i) => i.code)).toEqual(["value_not_in_quote"]);
  });

  it("accepts the whole number", () => {
    expect(countInQuoteIssues(16, "We need sixteen seats.")).toEqual([]);
    expect(countInQuoteIssues(25, "We need twenty-five seats.")).toEqual([]);
    expect(countInQuoteIssues(150, "We need 150 seats.")).toEqual([]);
  });
});

describe("valueInQuoteIssues matches whole words only", () => {
  const codes = (value: string, quote: string) => valueInQuoteIssues(value, quote).map((i) => i.code);

  it("rejects a value found only inside another word", () => {
    expect(codes("Pro", "approved refund of 237,50 EUR")).toEqual(["value_not_in_quote"]);
    expect(codes("Pro", "I have a problem with the Business plan")).toEqual(["value_not_in_quote"]);
    expect(codes("Ref", "approved refund of 237,50 EUR")).toEqual(["value_not_in_quote"]);
    expect(codes("ACC-5830", "Customer account: ACC-58307")).toEqual(["value_not_in_quote"]);
  });

  it("still ignores case, spaces and punctuation across words", () => {
    expect(codes("Pro", "move us to the pro plan")).toEqual([]);
    expect(codes("Velmora Digital S.r.l.", "changed to Velmora Digital S.r.l. last month")).toEqual([]);
    expect(codes("IT60X0542811101000000123456", "IBAN: IT60 X054 2811 1010 0000 0123 456")).toEqual([]);
  });
});
