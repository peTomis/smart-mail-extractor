import { COMMON_FIELDS, FIELDS_BY_INTENT, type ExtractionOutput, type FieldName } from "@/modules/extraction/extraction.schema";
import { validateAmount } from "./amounts";
import { validateDate } from "./dates";
import {
  validateAccountId,
  validateBillingFrequency,
  validateCount,
  validateEmailAddress,
  validateInvoiceNumber,
  validatePlan,
  validateUpdateType,
} from "./formats";
import { countInQuoteIssues, frequencyInQuoteIssues, quoteIssues, valueInQuoteIssues } from "./grounding";
import { validateIban } from "./iban";
import { error, hasErrors, warning, type Issue } from "./issues";
import { requirementsFor, type Requirement } from "./required-fields";
import { validateVat } from "./vat";

/*
 * Validates a model output deterministically. No LLM involved: this module only
 * sees data, so every rule here is testable on its own.
 */

export type FieldStatus = "missing" | "invalid" | "contradictory" | "valid";

export type FieldResult = { status: FieldStatus; issues: Issue[] };

export type RecordStatus =
  /** A required field is missing or invalid: the reply must ask the customer for it. */
  | "incomplete"
  /** Everything required is there, but some value needs a human look. */
  | "needs_review"
  /** No issue found by the deterministic checks. */
  | "ready";

export type ValidationResult = {
  fields: Record<FieldName, FieldResult>;
  /** Issues about the record as a whole (e.g. the intents), not about one field. */
  issues: Issue[];
  unmetRequirements: Requirement[];
  status: RecordStatus;
};

export type ValidationContext = {
  /** When the email was sent (ISO datetime): reference for relative dates. */
  sentAt: string;
  /** The full plain text of the email: every source quote must be found in it. */
  sourceText: string;
  /** The sender's name from the headers: a customer name may be taken from it. */
  senderName: string;
  /**
   * Fields whose value was set by the operator. They have no quote by design, so the
   * evidence checks (quote present, reason for a missing value) do not apply.
   */
  operatorFields?: ReadonlySet<FieldName>;
};

type Fields = ExtractionOutput["fields"];
type SingleField = Exclude<FieldName, "account_ids">;

/** Checks for a single value, per field: format, and for copied values that the value is in its quote. */
function checkValue(name: SingleField, fields: Fields, ctx: ValidationContext): Issue[] {
  const f = fields[name];
  const value = f.value;
  const quote = f.source_quote;
  if (value === null) return [];

  switch (name) {
    case "invoice_number":
      return [...validateInvoiceNumber(value as string), ...valueInQuoteIssues(value as string, quote)];
    case "amount":
    case "refund_amount":
      return validateAmount(value as { amount: number; currency: string | null }, quote);
    case "charge_date":
    case "occurred_at":
      return validateDate(value as string, quote, { sentAt: ctx.sentAt, pastEvent: true });
    case "deadline":
    case "effective_date":
      return validateDate(value as string, quote, { sentAt: ctx.sentAt });
    case "vat_number":
      return [...validateVat(value as string), ...valueInQuoteIssues(value as string, quote)];
    case "iban":
      return [...validateIban(value as string), ...valueInQuoteIssues(value as string, quote)];
    case "current_plan":
    case "requested_plan":
    case "plan_of_interest":
      return [...validatePlan(value as string), ...valueInQuoteIssues(value as string, quote)];
    case "billing_frequency":
      return [...validateBillingFrequency(value as string), ...frequencyInQuoteIssues(value as string, quote)];
    case "seats":
    case "team_size":
      return [...validateCount(value as number), ...countInQuoteIssues(value as number, quote)];
    case "update_type":
      return validateUpdateType(value as string);
    case "new_value": {
      // An email address or company details are copied; for the other update types
      // (payment method, preferences…) the value describes the change in the model's
      // words, so it cannot be found in the quote.
      const type = fields.update_type.value;
      const isEmail = type === "billing_email" || type === "user_email";
      const copied = isEmail || type === "company_details";
      return [...(isEmail ? validateEmailAddress(value as string) : []), ...(copied ? valueInQuoteIssues(value as string, quote) : [])];
    }
    case "customer_name":
      // The model often completes a first name from a signature ("Rosa") with the
      // sender's full name from the headers: both come from the email.
      return valueInQuoteIssues(value as string, quote).length === 0 || valueInQuoteIssues(value as string, ctx.senderName).length === 0
        ? []
        : [error("value_not_in_quote", `"${value}" appears neither in its quoted text "${quote}" nor in the sender's name: the value may be invented.`)];
    case "company_name":
    case "error_message":
      return valueInQuoteIssues(value as string, quote);
  }
}

/**
 * The same format checks for each conflicting alternative, since the operator may
 * pick one. They are reported as warnings on the field, so the field stays
 * "contradictory" (the conflict is what the operator must resolve first).
 */
function alternativeIssues(name: SingleField, fields: Fields, ctx: ValidationContext): Issue[] {
  return fields[name].alternatives.flatMap((alt) => {
    const asValue = { ...fields, [name]: { ...fields[name], value: alt.value, source_quote: alt.source_quote } } as Fields;
    return checkValue(name, asValue, ctx).map((issue) =>
      warning(issue.code, `The alternative ${JSON.stringify(alt.value)}: ${issue.message.charAt(0).toLowerCase()}${issue.message.slice(1)}`),
    );
  });
}

/** Warnings about missing evidence: a value without a quote, a null without a reason. */
/**
 * Fields that matter for the email's intents (primary and secondary). Only for
 * these does a missing value need a reason: an IBAN absent from a login problem
 * is normal, not something to explain.
 */
function relevantFields(output: ExtractionOutput): Set<FieldName> {
  const { primary, secondary } = output.intent;
  return new Set<FieldName>([...COMMON_FIELDS, ...[primary, ...secondary].flatMap((intent) => FIELDS_BY_INTENT[intent])]);
}

/**
 * A value without a quote is an error, not a warning: it cannot be traced to the
 * email, so it may be invented, and it must not satisfy a required field.
 */
function evidenceIssues(value: unknown, quote: string | null, missingReason: string | null, relevant = true): Issue[] {
  if (value === null) {
    return missingReason || !relevant ? [] : [warning("missing_without_reason", "The value is missing and no reason was given.")];
  }
  return quote ? [] : [error("quote_missing", "No source quote was given: the value cannot be traced to the email and may be invented.")];
}

function statusOf(present: boolean, issues: Issue[], hasAlternatives: boolean): FieldStatus {
  if (hasErrors(issues)) return "invalid";
  // Conflicting candidates without a chosen value are still a conflict, not a gap.
  if (hasAlternatives) return "contradictory";
  return present ? "valid" : "missing";
}

function intentIssues(output: ExtractionOutput): Issue[] {
  const { primary, secondary } = output.intent;
  return secondary.includes(primary)
    ? [warning("intent_repeated", `The primary intent ${primary} is also listed among the secondary intents.`)]
    : [];
}

export function validateExtraction(output: ExtractionOutput, ctx: ValidationContext): ValidationResult {
  const fields = {} as Record<FieldName, FieldResult>;
  const relevant = relevantFields(output);
  const byOperator = (name: FieldName) => ctx.operatorFields?.has(name) ?? false;

  for (const name of Object.keys(output.fields) as FieldName[]) {
    if (name === "account_ids") {
      const { values, missing_reason } = output.fields.account_ids;
      const issues = values.flatMap((v) => [
        ...validateAccountId(v.value),
        ...valueInQuoteIssues(v.value, v.source_quote),
        ...(byOperator(name) ? [] : evidenceIssues(v.value, v.source_quote, null)),
        ...quoteIssues(v.source_quote, ctx.sourceText),
      ]);
      if (values.length === 0 && !byOperator(name)) issues.push(...evidenceIssues(null, null, missing_reason));
      fields[name] = { status: statusOf(values.length > 0, issues, false), issues };
      continue;
    }

    const f = output.fields[name];
    const issues = [
      ...checkValue(name, output.fields, ctx),
      ...(byOperator(name) ? [] : evidenceIssues(f.value, f.source_quote, f.missing_reason, relevant.has(name))),
      ...quoteIssues(f.source_quote, ctx.sourceText),
      ...f.alternatives.flatMap((a) => quoteIssues(a.source_quote, ctx.sourceText)),
      ...alternativeIssues(name, output.fields, ctx),
    ];
    if (f.alternatives.length > 0) {
      const others = f.alternatives.map((a) => JSON.stringify(a.value)).join(", ");
      issues.push(
        f.value === null
          ? warning("contradictory", `The email gives conflicting values (${others}) and none is clearly current: the operator must decide.`)
          : warning("contradictory", `The email also mentions ${others} for this field: the operator must decide.`),
      );
    }
    fields[name] = { status: statusOf(f.value !== null, issues, f.alternatives.length > 0), issues };
  }

  // A requirement needs an actual value that passed the checks: a conflict without
  // a chosen value, or an invalid value, does not satisfy it.
  const hasValue = (name: FieldName) =>
    name === "account_ids" ? output.fields.account_ids.values.length > 0 : output.fields[name].value !== null;
  const usable = (name: FieldName) => hasValue(name) && fields[name].status !== "invalid";
  const unmetRequirements = requirementsFor(output).filter((req) => !req.anyOf.some(usable));
  const issues = intentIssues(output);

  return { fields, issues, unmetRequirements, status: recordStatus(fields, issues, unmetRequirements) };
}

/** Incomplete beats needs_review: a missing required value is the first thing to fix. */
export function recordStatus(
  fields: Record<FieldName, FieldResult>,
  recordIssues: readonly Issue[],
  unmetRequirements: readonly Requirement[],
): RecordStatus {
  if (unmetRequirements.length > 0) return "incomplete";
  const anyIssue = recordIssues.length > 0 || Object.values(fields).some((f) => f.issues.length > 0 && f.status !== "missing");
  return anyIssue ? "needs_review" : "ready";
}
