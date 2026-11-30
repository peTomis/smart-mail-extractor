import { describe, expect, it } from "vitest";
import { findAmounts, parseNumber, validateAmount } from "./amounts";

const codes = (amount: number, currency: string | null, quote: string | null) =>
  validateAmount({ amount, currency }, quote).map((i) => i.code);

describe("parseNumber", () => {
  it.each([
    ["49", 49],
    ["49,00", 49],
    ["95.59", 95.59],
    ["1.234,50", 1234.5],
    ["1,234.50", 1234.5],
    ["1,176", 1176],
    ["1.080", 1080],
    ["1 080", 1080],
    ["12.000,00", 12000],
  ])("reads %j as %d", (token, value) => {
    expect(parseNumber(token)).toBe(value);
  });
});

describe("findAmounts", () => {
  it("ignores digits that belong to an identifier or a date", () => {
    expect(findAmounts("Invoice: INV-2026-0941")).toEqual([]);
    expect(findAmounts("Customer account: ACC-58307")).toEqual([]);
    expect(findAmounts("paid on 12/03/2026")).toEqual([]);
    expect(findAmounts("INV-2026-0941: 49,00 EUR, also 120EUR")).toEqual([
      { amount: 49, currency: "EUR" },
      { amount: 120, currency: "EUR" },
    ]);
  });

  it("finds amounts with their currency, before or after the number", () => {
    expect(findAmounts("charged €49 and then 89,00 EUR, not £67.84")).toEqual([
      { amount: 49, currency: "EUR" },
      { amount: 89, currency: "EUR" },
      { amount: 67.84, currency: "GBP" },
    ]);
  });
});

describe("validateAmount", () => {
  it("accepts an amount found in the quote", () => {
    expect(codes(1234.5, "EUR", "total expenditure of 1.234,50 €")).toEqual([]);
  });

  it("rejects an amount that is not in the quote (588 written, 598 extracted)", () => {
    expect(codes(598, "EUR", "The amount taken from our account was 588,00 EUR")).toEqual(["amount_not_in_quote"]);
  });

  it("warns about non-euro amounts, which are never converted", () => {
    expect(codes(67.84, "GBP", "Our latest card statement shows £67.84")).toEqual(["amount_currency"]);
  });

  it("rejects a currency different from the one in the quote", () => {
    expect(codes(350, "EUR", "starts at $350")).toEqual(["amount_currency_mismatch"]);
  });

  it("warns when no currency is written, instead of assuming euro", () => {
    expect(codes(49, null, "We were charged 49")).toEqual(["amount_currency_missing"]);
  });

  it("rejects zero or negative amounts", () => {
    expect(codes(0, "EUR", null)).toEqual(["amount_not_positive"]);
  });
});
