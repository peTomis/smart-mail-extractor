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
