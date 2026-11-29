/**
 * Separates the latest message of an email from the earlier messages quoted
 * below it.
 *
 * Extraction works on the latest message; earlier messages are passed to the
 * model as context only. The split happens at the first line that starts a
 * quoted reply. Forwarded content is NOT treated as history: it is material the
 * sender is sharing (e.g. an invoice they received) and stays in the latest
 * message.
 *
 * The patterns below are the reply headers that occur in the dataset
 * (data/generated); an unknown format is not split, which is the safe default:
 * the model then sees the whole text as the latest message.
 */

export type Thread = {
  latestMessage: string;
  /** Earlier messages, as quoted in the email; null when there are none. */
  quotedHistory: string | null;
};

const REPLY_HEADERS: readonly RegExp[] = [
  // "On 13/03/2026 at 15:22, Tallyo Support wrote:", "… replied:", "Le 18 mars 2026 à 16:40, … a écrit :"
  /(wrote|replied|a écrit)\s*:\s*$/i,
  // "14 April 2026 — Tallyo Sales:", "2 April, Tallyo Support:", "31/03/2026 — Tallyo Support:",
  // "30 March 2026, 09:14 — Tallyo Support:"
  /^\d{1,2}(\/\d{1,2}\/\d{4}| [A-Z][a-z]+( \d{4})?)(,? \d{1,2}:\d{2})?\s*(—|–|,)\s*[^:]{2,60}:\s*$/,
  // "Original enquiry, 27 March:"
  /^Original (enquiry|message)\b.*:\s*$/i,
];

/** Outlook-style header: "From: …" followed within two lines by "Sent: …". */
function isOutlookHeader(lines: readonly string[], i: number): boolean {
  return /^From:/i.test(lines[i]) && lines.slice(i + 1, i + 3).some((line) => /^Sent:/i.test(line));
}

const isQuotedLine = (line: string) => /^>/.test(line);

/** "---------- Forwarded message ---------", "--- Forwarded message ---", "Forwarded message". */
const isForwardMarker = (line: string) => /^-*\s*Forwarded message\b/i.test(line);

export function splitThread(text: string): Thread {
  const lines = text.split("\n").map((line) => line.trim());

  // Everything after a forward marker is forwarded content, which belongs to the
  // latest message: reply headers inside it (e.g. "From: … Sent: …") are ignored.
  const forwardAt = lines.findIndex(isForwardMarker);
  const searchable = forwardAt === -1 ? lines : lines.slice(0, forwardAt);

  let start = searchable.findIndex(
    (line, i) => REPLY_HEADERS.some((re) => re.test(line)) || isOutlookHeader(searchable, i),
  );
  // No header, but a block of "> " lines: the history starts there.
  if (start === -1) start = searchable.findIndex(isQuotedLine);

  if (start === -1) return { latestMessage: text.trim(), quotedHistory: null };

  const latest = lines.slice(0, start).join("\n").trim();
  const history = lines.slice(start).join("\n").trim();
  return { latestMessage: latest, quotedHistory: history || null };
}
