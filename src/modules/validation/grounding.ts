import { error, type Issue } from "./issues";

/*
 * Grounding: every source quote returned by the model must actually appear in
 * the email. A quote that cannot be found means the value may be invented, so the
 * field is marked invalid.
 *
 * The comparison ignores differences in whitespace (line breaks, repeated
 * spaces), which models commonly normalise, and nothing else: letters,
 * punctuation and case must match.
 *
 * Limit: a genuine quote does not prove the value is the RIGHT one. "My colleague
 * has ACC-12345, mine is ACC-67890" contains both IDs; picking the wrong one is a
 * comprehension error that only human review can catch (see README).
 */

const normalize = (text: string) => text.replace(/\s+/g, " ").trim();

export function isGrounded(quote: string, sourceText: string): boolean {
  const q = normalize(quote);
  return q !== "" && normalize(sourceText).includes(q);
}

export function quoteIssues(quote: string | null, sourceText: string): Issue[] {
  if (!quote) return [];
  return isGrounded(quote, sourceText)
    ? []
    : [error("quote_not_in_email", `The quoted text "${quote}" does not appear in the email: the value may be invented.`)];
}

/** Letters and digits only, lowercase: "IT60 X054-2811" and "it60x0542811" compare equal. */
const compact = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/**
 * For values copied from the email (identifiers, names, plans, error messages, new
 * details) the value must also appear inside its own quote. Without this, a genuine
 * quote could carry a different value ("Invoice: INV-2026-0941" with value
 * INV-2026-0942, or "My name is Alice." with value "Invented Person") and pass.
 * Case, spaces and punctuation are ignored, since the model may normalise them; a
 * shorter value is fine ("Sophie" from "Sophie Delvane").
 * Dates and amounts are covered differently: they are read again from the quote.
 * Interpreted values (billing frequency, update type, counts) are not checked this
 * way, because the value legitimately differs from the text ("annual" → yearly).
 */
export function valueInQuoteIssues(value: string, quote: string | null): Issue[] {
  if (!quote) return [];
  return compact(quote).includes(compact(value))
    ? []
    : [error("value_not_in_quote", `"${value}" does not appear in its quoted text "${quote}": the value may have been changed.`)];
}
