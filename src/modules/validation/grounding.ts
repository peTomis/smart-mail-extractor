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
 * Whether `value` matches whole words of `text`: its letters and digits must equal a
 * run of consecutive words, ignoring case, spaces and punctuation. "IT60 X054 2811"
 * matches IT60X0542811 and "Sophie Delvane" matches Sophie, but "approved" does not
 * match Pro: a value never matches part of a word.
 */
function inWholeWords(value: string, text: string): boolean {
  const target = compact(value);
  if (target === "") return true;
  const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  for (let start = 0; start < words.length; start++) {
    let joined = "";
    for (let end = start; end < words.length && joined.length < target.length; end++) {
      joined += words[end];
      if (joined === target) return true;
    }
  }
  return false;
}

/**
 * For values copied from the email (identifiers, names, plans, error messages, new
 * details) the value must also appear inside its own quote, as whole words. Without
 * this, a genuine quote could carry a different value ("Invoice: INV-2026-0941" with
 * value INV-2026-0942, or "My name is Alice." with value "Invented Person") and pass.
 * Case, spaces and punctuation are ignored, since the model may normalise them; a
 * shorter value is fine ("Sophie" from "Sophie Delvane").
 * Dates and amounts are covered differently: they are read again from the quote;
 * counts and billing frequencies have their own checks below.
 */
export function valueInQuoteIssues(value: string, quote: string | null): Issue[] {
  if (!quote) return [];
  return inWholeWords(value, quote)
    ? []
    : [error("value_not_in_quote", `"${value}" does not appear in its quoted text "${quote}": the value may have been changed.`)];
}

const NUMBER_WORDS = [
  "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
  "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen",
];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

/**
 * Whole numbers written in English words, as complete expressions: "twenty-five" is
 * 25 (never 20 and 5), "sixteen" is 16 (never 6). Word boundaries on both sides, and
 * the compound form is tried first.
 */
const WORD_NUMBER = new RegExp(
  `\\b(?:(${TENS.slice(2).join("|")})(?:[\\s-]+(${NUMBER_WORDS.slice(1, 10).join("|")}))?|(${NUMBER_WORDS.join("|")}))\\b`,
  "gi",
);

/** Every whole number written in a piece of text, in digits or in words. */
export function findCounts(text: string): number[] {
  const found: number[] = [];
  // Thousands separators first: "1.200" and "1,200" are 1200.
  const plain = text.replace(/(\d)[.,\s](?=\d{3}(?!\d))/g, "$1");
  // Whole digit groups only: not part of a decimal, an identifier or a date ("ACC-58307", "12/03").
  for (const m of plain.matchAll(/(?<![\p{L}\d\-/.,])\d+(?:[.,]\d+)?(?![\d\p{L}\-/])/gu)) {
    if (!/[.,]/.test(m[0])) found.push(Number(m[0]));
  }
  for (const m of text.matchAll(WORD_NUMBER)) {
    const [, tens, ones, single] = m.map((g) => g?.toLowerCase());
    found.push(single !== undefined ? NUMBER_WORDS.indexOf(single) : TENS.indexOf(tens) * 10 + (ones ? NUMBER_WORDS.indexOf(ones) : 0));
  }
  return found;
}

/**
 * A count (seats, team size) must be written in its quote, in digits ("15 seats",
 * "1,200 people") or in words ("fifteen users", "twenty-five"): the whole number,
 * compared by value.
 */
export function countInQuoteIssues(value: number, quote: string | null): Issue[] {
  if (!quote) return [];
  return findCounts(quote).includes(value)
    ? []
    : [error("value_not_in_quote", `${value} is not written in its quoted text "${quote}": the value may be invented.`)];
}

/** Words that support each billing frequency in a quote. */
const FREQUENCY_WORDS: Record<string, RegExp> = {
  monthly: /\bmonth(ly)?\b|\bper month\b|\bevery month\b/i,
  yearly: /\byear(ly)?\b|\bannual(ly)?\b|\bper year\b|\b12 months\b/i,
};

/** A billing frequency is interpreted ("annual" → yearly), but its quote must still say so. */
export function frequencyInQuoteIssues(value: string, quote: string | null): Issue[] {
  if (!quote || !FREQUENCY_WORDS[value]) return [];
  return FREQUENCY_WORDS[value].test(quote)
    ? []
    : [error("value_not_in_quote", `Nothing in its quoted text "${quote}" says "${value}": the value may be invented.`)];
}
