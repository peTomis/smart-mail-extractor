import { error, warning, type Issue } from "./issues";

/*
 * Amounts are checked against the quoted text: the number the model returns must
 * be one of the amounts written there. Amounts are written in many ways in the
 * dataset (€49, 49,00 EUR, 1.234,50 €, €1,176, 1 080 €), so the parser decides
 * separators by position: the last separator followed by one or two digits is
 * the decimal one; a separator followed by exactly three digits groups
 * thousands. Money never has three decimals, which makes this unambiguous.
 */

export type AmountMention = { amount: number; currency: string | null };

const CURRENCY_SYMBOLS: Record<string, string> = { "€": "EUR", "£": "GBP", $: "USD" };

/** Parses a number written with European or English separators. */
export function parseNumber(token: string): number | null {
  const raw = token.replace(/\s/g, "");
  const lastSep = Math.max(raw.lastIndexOf(","), raw.lastIndexOf("."));
  const decimals = lastSep === -1 ? "" : raw.slice(lastSep + 1);

  let normalized: string;
  if (lastSep !== -1 && decimals.length <= 2) {
    // last separator is the decimal one; the others group thousands
    normalized = raw.slice(0, lastSep).replace(/[.,]/g, "") + "." + decimals;
  } else {
    // no decimals: every separator groups thousands
    normalized = raw.replace(/[.,]/g, "");
  }
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

/**
 * Whether the number at [start, end) is part of an identifier or a date rather than
 * an amount: digits glued to letters or joined by "-" or "/" ("INV-2026-0941",
 * "ACC-58307", "12/03/2026"). Without this, 2026 in an invoice number would count
 * as an amount written in the quote.
 */
function insideToken(text: string, start: number, end: number, hasCurrencyAfter: boolean): boolean {
  const before = text[start - 1] ?? "";
  const after = text[end] ?? "";
  if (/[\p{L}\d\-/]/u.test(before)) return true;
  if (/[\-/]/.test(after) && /[\p{L}\d]/u.test(text[end + 1] ?? "")) return true;
  return !hasCurrencyAfter && /\p{L}/u.test(after);
}

/** Finds every amount in a piece of text, with its currency when written next to it. */
export function findAmounts(text: string): AmountMention[] {
  const number = String.raw`\d{1,3}(?:[.,\s]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?`;
  const pattern = new RegExp(String.raw`([€£$])\s?(${number})|(${number})\s?(€|EUR|GBP|USD|£|\$)?`, "g");
  const found: AmountMention[] = [];
  for (const m of text.matchAll(pattern)) {
    const token = m[2] ?? m[3];
    const start = m.index + m[0].indexOf(token);
    if (insideToken(text, start, start + token.length, m[4] !== undefined)) continue;
    const amount = parseNumber(token);
    if (amount === null) continue;
    const symbol = m[1] ?? m[4];
    found.push({ amount, currency: symbol ? (CURRENCY_SYMBOLS[symbol] ?? symbol) : null });
  }
  return found;
}

export function validateAmount(value: { amount: number; currency: string | null }, quote: string | null): Issue[] {
  const issues: Issue[] = [];
  const currency = value.currency?.trim().toUpperCase() ?? null;

  if (!(value.amount > 0)) {
    issues.push(error("amount_not_positive", `The amount must be greater than zero (got ${value.amount}).`));
  }
  if (currency === null) {
    issues.push(warning("amount_currency_missing", "No currency is written next to the amount: it was not assumed, check it manually."));
  } else if (currency !== "EUR") {
    issues.push(warning("amount_currency", `The amount is in ${currency}: only euro is supported, so it is reported as is and not converted.`));
  }

  if (quote) {
    const match = findAmounts(quote).find((m) => Math.abs(m.amount - value.amount) < 0.005);
    if (!match) {
      issues.push(error("amount_not_in_quote", `${value.amount} ${currency ?? ""} does not match any amount in the quoted text "${quote}".`));
    } else if (match.currency && currency && match.currency !== currency) {
      issues.push(error("amount_currency_mismatch", `The quoted text says ${match.currency}, not ${currency}.`));
    }
  }
  return issues;
}
