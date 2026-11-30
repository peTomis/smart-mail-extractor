import {
  COMMON_FIELDS,
  FIELDS_BY_INTENT,
  type ExtractionOutput,
  type FieldName,
  type Intent,
} from "@/modules/extraction/extraction.schema";
import type { Email } from "@/modules/email/email.schema";
import type { BuiltRecord } from "@/modules/record/record";

/*
 * Draft reply, built from the record by fixed templates: no LLM.
 *
 * - It only states values that passed the checks with no warning (status "valid"
 *   and no issue; this includes values set by the operator). A value that is
 *   invalid, in conflict or uncertain is never written as fact: the reply asks the
 *   customer to confirm it (invalid values, unresolved conflicts, dates whose day
 *   and month could be swapped), or leaves it out for the operator to check (other
 *   warnings, e.g. a date that could not be read back from its quote).
 * - It asks for exactly the required data that is missing.
 * - The same record always gives the same text: testable, and free in Replay mode.
 *
 * It is a draft for the operator to review and edit, never sent automatically.
 */

export type DraftReply =
  | { kind: "draft"; text: string }
  /** No reply is suggested; `reason` says why. */
  | { kind: "none"; reason: string };

/** Issues that mean the model got the value wrong: never put to the customer as theirs. */
const MODEL_ERRORS = new Set(["quote_not_in_email", "value_not_in_quote", "quote_missing"]);

const SIGNATURE = "Kind regards,\nTallyo Support";

/** How each field is asked for, in plain language. */
const ASK: Record<FieldName, string> = {
  customer_name: "your name",
  company_name: "your company name",
  account_ids: "your Tallyo account ID (e.g. ACC-12345)",
  deadline: "the date by which you need an answer",
  invoice_number: "the invoice number (e.g. INV-2026-0042)",
  amount: "the amount in question, with its currency",
  refund_amount: "the amount you would like refunded, with its currency",
  charge_date: "the date of the charge",
  vat_number: "your VAT number",
  iban: "the IBAN",
  current_plan: "your current plan",
  requested_plan: "the plan you would like (Starter, Pro or Business)",
  plan_of_interest: "the plan you are interested in (Starter, Pro or Business)",
  billing_frequency: "the billing frequency you prefer (monthly or yearly)",
  seats: "the number of seats you need",
  team_size: "the size of your team",
  effective_date: "the date from which the change should apply",
  update_type: "which details you would like us to update",
  new_value: "the new details",
  error_message: "the exact error message you see",
  occurred_at: "when the problem happened",
};

/** Short names, used when asking to confirm a value. */
const NAME: Record<FieldName, string> = {
  customer_name: "your name",
  company_name: "the company name",
  account_ids: "the account ID",
  deadline: "the deadline",
  invoice_number: "the invoice number",
  amount: "the amount",
  refund_amount: "the refund amount",
  charge_date: "the date of the charge",
  vat_number: "the VAT number",
  iban: "the IBAN",
  current_plan: "your current plan",
  requested_plan: "the plan you would like",
  plan_of_interest: "the plan you are interested in",
  billing_frequency: "the billing frequency",
  seats: "the number of seats",
  team_size: "the team size",
  effective_date: "the date from which the change should apply",
  update_type: "which details to update",
  new_value: "the new details",
  error_message: "the error message",
  occurred_at: "when the problem happened",
};

/** How a secondary request is acknowledged ("We have also noted your request about …"). */
const ALSO: Partial<Record<Intent, string>> = {
  billing_issue: "a billing question",
  refund_request: "a refund",
  subscription_change: "a change to your subscription",
  cancellation: "a cancellation",
  account_access: "access to your account",
  account_update: "an update to your account details",
  technical_issue: "a technical problem",
  how_to_question: "how to use Tallyo",
  feature_request: "a new feature",
  sales_inquiry: "pricing",
  legal_compliance: "a legal or compliance matter",
  security_report: "a security concern",
};

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** A value as written in the reply: dates spelled out, amounts with their currency. */
export function formatForReply(value: unknown): string {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split("-").map(Number);
    return `${d} ${MONTHS[m - 1]} ${y}`;
  }
  if (Array.isArray(value)) return value.join(", ");
  if (value !== null && typeof value === "object" && "amount" in value) {
    const { amount, currency } = value as { amount: number; currency: string | null };
    return currency ? `${amount.toFixed(2)} ${currency}` : amount.toFixed(2);
  }
  return String(value);
}

/** The other reading of an ambiguous date (2026-04-03 → 2026-03-04), or null if there is none. */
function swapDayAndMonth(date: string): string | null {
  const [y, m, d] = date.split("-");
  return Number(d) <= 12 && d !== m ? `${y}-${d}-${m}` : null;
}

export function draftReply(record: BuiltRecord | null, email: Email): DraftReply {
  if (!record || record.output === null || record.validation === null) {
    return { kind: "none", reason: "There is no usable extraction yet: extract the email first." };
  }
  const { output, validation } = record;
  const primary = output.intent.primary;
  if (primary === "no_action") {
    return { kind: "none", reason: "This email needs no reply (bounce, auto-reply, spam, unsolicited offer or plain feedback)." };
  }

  /** A value the reply may state: present, passed every check, and no warning on it. */
  const usable = (name: FieldName): string | null => {
    const { status, issues } = validation.fields[name];
    if (status !== "valid" || issues.length > 0) return null;
    const value = name === "account_ids" ? output.fields.account_ids.values.map((v) => v.value) : output.fields[name].value;
    if (value === null || (Array.isArray(value) && value.length === 0)) return null;
    return formatForReply(value);
  };

  const name = usable("customer_name") ?? email.from_name;
  const paragraphs = [`Hello ${name},`, opening(primary, usable)];

  for (const intent of output.intent.secondary) {
    if (intent !== primary && ALSO[intent]) paragraphs.push(`We have also noted your request about ${ALSO[intent]}.`);
  }

  const { requests, confirmations } = whatToAsk(record, output);
  if (requests.length > 0) {
    paragraphs.push(`To proceed, could you please send us:\n${requests.map((r) => `- ${r}`).join("\n")}`);
  }
  if (confirmations.length > 0) {
    paragraphs.push(`${requests.length > 0 ? "Could you also confirm" : "Could you please confirm"}:\n${confirmations.map((c) => `- ${c}`).join("\n")}`);
  }
  if (requests.length === 0 && confirmations.length === 0) paragraphs.push(followUp(primary));

  paragraphs.push(SIGNATURE);
  return { kind: "draft", text: paragraphs.join("\n\n") };
}

function opening(intent: Intent, usable: (name: FieldName) => string | null): string {
  const invoice = usable("invoice_number");
  switch (intent) {
    case "billing_issue":
      return `Thank you for your message about ${invoice ? `invoice ${invoice}` : "your invoice"}. We are looking into it.`;
    case "refund_request": {
      const amount = usable("refund_amount");
      return `Thank you for your refund request${amount ? ` of ${amount}` : ""}${invoice ? ` for invoice ${invoice}` : ""}. We are reviewing it.`;
    }
    case "subscription_change": {
      const plan = usable("requested_plan");
      const frequency = usable("billing_frequency");
      const from = usable("effective_date");
      return `Thank you for your request to change your subscription${plan ? ` to the ${plan} plan` : ""}${frequency ? `, billed ${frequency}` : ""}${from ? `, from ${from}` : ""}.`;
    }
    case "cancellation": {
      const from = usable("effective_date");
      return `We have received your cancellation request${from ? `, to take effect on ${from}` : ""}.`;
    }
    case "account_access":
      return "We are sorry to hear you are having trouble accessing your account.";
    case "account_update":
      return "Thank you for asking us to update your account details.";
    case "technical_issue": {
      const error = usable("error_message");
      return `Thank you for reporting this problem${error ? ` (error: "${error}")` : ""}. We are looking into it.`;
    }
    case "how_to_question":
      return "Thank you for your question.";
    case "feature_request":
      return "Thank you for your suggestion. We will pass it on to our product team.";
    case "sales_inquiry": {
      const plan = usable("plan_of_interest");
      return `Thank you for your interest in Tallyo${plan ? ` and the ${plan} plan` : ""}.`;
    }
    case "legal_compliance":
      return "Thank you for your message. We will forward it to the team responsible for legal and compliance matters.";
    case "security_report":
      return "Thank you for letting us know. We are escalating your report to our security team as a priority.";
    default:
      return "Thank you for your message.";
  }
}

function followUp(intent: Intent): string {
  if (intent === "security_report") return "Please do not reply with passwords or other credentials. We will contact you as soon as possible.";
  return "We will get back to you shortly.";
}

/**
 * What to ask: required data that is missing (`requests`), and values relevant to
 * the request that are invalid, in conflict or ambiguous dates (`confirmations`). A field is asked
 * about once.
 */
function whatToAsk(record: BuiltRecord, output: ExtractionOutput): { requests: string[]; confirmations: string[] } {
  const validation = record.validation!;
  const asked = new Set<FieldName>();
  const requests: string[] = [];
  const confirmations: string[] = [];

  // Errors made by the model (an invented quote, a value changed from its quote) are
  // not the customer's: the reply does not ask them to confirm such a value. If the
  // field is required it is asked for as missing; otherwise the operator fixes it.
  const modelError = (name: FieldName) =>
    validation.fields[name].issues.some((i) => MODEL_ERRORS.has(i.code));

  const confirmation = (name: FieldName): string | null => {
    const { status } = validation.fields[name];
    if (modelError(name)) return null;
    if (status === "invalid") return `${NAME[name]}: the one in your message does not appear to be valid`;
    // 03/04/2026 may be 3 April or 4 March: ask which, giving both readings.
    if (status === "valid" && validation.fields[name].issues.some((i) => i.code === "date_ambiguous")) {
      const read = output.fields[name as Exclude<FieldName, "account_ids">].value as string;
      const swapped = swapDayAndMonth(read);
      if (swapped) return `${NAME[name]}: did you mean ${formatForReply(read)} or ${formatForReply(swapped)}?`;
    }
    // Only an unresolved conflict is asked about. If the customer already said which
    // value is current ("the 26th, not the 24th"), asking again would be odd: the
    // operator checks it in the review, and the reply does not state it.
    if (status === "contradictory" && name !== "account_ids" && output.fields[name].value === null) {
      const values = output.fields[name].alternatives.map((a) => formatForReply(a.value));
      return `${NAME[name]}: your message mentions ${values.join(" and ")}`;
    }
    return null;
  };

  for (const req of validation.unmetRequirements) {
    const toConfirm = req.anyOf.find((n) => confirmation(n) !== null);
    if (toConfirm) {
      confirmations.push(confirmation(toConfirm)!);
      asked.add(toConfirm);
    } else {
      requests.push(req.anyOf.map((n) => ASK[n]).join(", or "));
    }
    req.anyOf.forEach((n) => asked.add(n));
  }

  const relevant = new Set<FieldName>([...COMMON_FIELDS, ...FIELDS_BY_INTENT[output.intent.primary]]);
  for (const name of relevant) {
    if (asked.has(name)) continue;
    const c = confirmation(name);
    if (c) {
      confirmations.push(c);
      asked.add(name);
    }
  }
  return { requests, confirmations };
}
