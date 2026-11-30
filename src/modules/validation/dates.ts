import { error, warning, type Issue } from "./issues";

/*
 * Dates are checked in three ways:
 *
 * 1. The value is a real calendar date in ISO format (2026-02-31 is rejected).
 * 2. The value matches a date found in the quoted text. Dates are read from the
 *    quote by code, including relative ones ("yesterday", "last Tuesday"),
 *    which are resolved from the date the email was sent — never by the model.
 * 3. Plausibility: an event date (charge, incident) after the email was sent is
 *    suspicious.
 *
 * Numeric dates are read in European order (DD/MM/YYYY), as stated in the README
 * assumptions; when day and month could be swapped (03/04/2026) a warning is
 * raised instead of silently trusting the assumption.
 */

/** `yearAssumed`: no year was written ("5 January"), so the year of the sending date was used. */
export type DateMention = { iso: string; relative: boolean; ambiguous: boolean; yearAssumed?: boolean };

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const MONTH = `(${MONTHS.join("|")}|${MONTHS.map((m) => m.slice(0, 3)).join("|")})`;
const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

function toIso(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  const valid = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return valid ? date.toISOString().slice(0, 10) : null;
}

function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

const monthIndex = (name: string) => MONTHS.findIndex((m) => m.startsWith(name.toLowerCase().slice(0, 3))) + 1;

/** The sender's local date, taken as written in the timestamp (no timezone conversion). */
export const localDate = (sentAt: string) => sentAt.slice(0, 10);

/** Finds every date mentioned in a piece of text. */
export function findDates(text: string, sentAt: string): DateMention[] {
  const today = localDate(sentAt);
  const year = Number(today.slice(0, 4));
  const found: DateMention[] = [];
  const add = (iso: string | null, relative = false, ambiguous = false, yearAssumed = false) => {
    if (iso) found.push({ iso, relative, ambiguous, ...(yearAssumed ? { yearAssumed } : {}) });
  };

  // 2026-02-26
  for (const m of text.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) add(toIso(+m[1], +m[2], +m[3]));

  // 26/02/2026, 26.02.2026, 26-02-2026 (European order)
  for (const m of text.matchAll(/\b(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})\b/g)) {
    const [day, month] = [+m[1], +m[2]];
    add(toIso(+m[3], month, day), false, day <= 12 && month <= 12 && day !== month);
  }

  // 26 February 2026, 26th of February, 26 Feb
  const dayFirst = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}\\b(?:,?\\s+(\\d{4}))?`, "gi");
  for (const m of text.matchAll(dayFirst)) add(toIso(m[3] ? +m[3] : year, monthIndex(m[2]), +m[1]), false, false, !m[3]);

  // February 26, 2026
  const monthFirst = new RegExp(`\\b${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(\\d{4}))?`, "gi");
  for (const m of text.matchAll(monthFirst)) add(toIso(m[3] ? +m[3] : year, monthIndex(m[1]), +m[2]), false, false, !m[3]);

  // relative dates
  if (/\btoday\b/i.test(text)) add(today, true);
  if (/\byesterday\b/i.test(text)) add(addDays(today, -1), true);
  if (/\btomorrow\b/i.test(text)) add(addDays(today, 1), true);
  for (const m of text.matchAll(/\b(last|next)\s+(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/gi)) {
    const target = WEEKDAYS.indexOf(m[2].toLowerCase());
    const current = new Date(`${today}T00:00:00Z`).getUTCDay();
    const back = (current - target + 7) % 7 || 7;
    const ahead = (target - current + 7) % 7 || 7;
    add(addDays(today, m[1].toLowerCase() === "last" ? -back : ahead), true);
  }
  if (/\bend of (the|this) month\b/i.test(text)) {
    const [y, mo] = today.split("-").map(Number);
    // day 0 of the next month is the last day of this month
    add(new Date(Date.UTC(y, mo, 0)).toISOString().slice(0, 10), true);
  }

  return found;
}

export type DateCheckOptions = {
  sentAt: string;
  /** Event dates (a charge, an incident) cannot be later than the email itself. */
  pastEvent?: boolean;
};

export function validateDate(value: string, quote: string | null, { sentAt, pastEvent = false }: DateCheckOptions): Issue[] {
  const [y, m, d] = value.split("-").map(Number);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || toIso(y, m, d) === null) {
    return [error("date_invalid", `"${value}" is not a valid calendar date.`)];
  }

  const issues: Issue[] = [];
  const mentions = quote ? findDates(quote, sentAt) : [];
  const match = mentions.find((mention) => mention.iso === value);

  if (quote && mentions.length === 0) {
    issues.push(warning("date_unverifiable", `The date could not be read from the quoted text "${quote}"; check it manually.`));
  } else if (quote && !match) {
    issues.push(error("date_not_in_quote", `${value} does not match the date in the quoted text "${quote}".`));
  }
  // The other reading (month/day) only counts if it is possible: a charge cannot
  // have happened after the email was sent.
  const otherReading = toIso(y, d, m);
  const otherPossible = otherReading !== null && otherReading !== value && !(pastEvent && otherReading > localDate(sentAt));
  if (match?.ambiguous && otherPossible) {
    issues.push(warning("date_ambiguous", `"${quote}" was read as day/month (European order); it could also mean month/day.`));
  }
  if (pastEvent && value > localDate(sentAt)) {
    issues.push(warning("date_after_email", `${value} is after the date the email was sent (${localDate(sentAt)}).`));
  }
  // A date written without a year takes the year of the email. For a deadline or a
  // start date that lands before the email ("5 January" in a December email), the
  // sender probably meant next year: the code does not guess, it warns.
  if (!pastEvent && match?.yearAssumed && value < localDate(sentAt)) {
    issues.push(
      warning("date_year_assumed", `"${quote}" has no year, so ${value} was assumed, which is before the email was sent: check the year.`),
    );
  }
  return issues;
}
