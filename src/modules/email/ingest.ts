import { type Email } from "./email.schema";
import { htmlToText } from "./html-to-text";
import { splitThread } from "./thread";

/**
 * Problems found in the email itself, before any extraction. They never block
 * processing: the email is still extracted and the operator sees the issue.
 */
export type IngestionIssue = {
  code: "invalid_sender_address" | "empty_body" | "empty_latest_message";
  message: string;
};

export type IngestedEmail = {
  email: Email;
  /** Full plain-text body (HTML converted). */
  text: string;
  latestMessage: string;
  quotedHistory: string | null;
  issues: IngestionIssue[];
};

/** Deliberately simple: one "@", no spaces, a dot in the domain. */
const EMAIL_ADDRESS = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ingest(email: Email): IngestedEmail {
  const text = email.format === "html" ? htmlToText(email.body) : email.body.trim();
  const { latestMessage, quotedHistory } = splitThread(text);
  const issues: IngestionIssue[] = [];

  if (!EMAIL_ADDRESS.test(email.from_email)) {
    issues.push({
      code: "invalid_sender_address",
      message: `The sender address "${email.from_email}" is not a valid email address. It is kept as received, not corrected.`,
    });
  }
  if (text === "") {
    issues.push({ code: "empty_body", message: "The email has no text." });
  } else if (latestMessage === "") {
    issues.push({
      code: "empty_latest_message",
      message: "The email contains only quoted earlier messages, no new text.",
    });
  }

  return { email, text, latestMessage, quotedHistory, issues };
}
