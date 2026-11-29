import type { ExtractionOutput, FieldName } from "@/modules/extraction/extraction.schema";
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
import { validateIban } from "./iban";
import { hasErrors, warning, type Issue } from "./issues";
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
  unmetRequirements: Requirement[];
  status: RecordStatus;
};

export type ValidationContext = {
  /** When the email was sent (ISO datetime): reference for relative dates. */
  sentAt: string;
};

type Fields = ExtractionOutput["fields"];
type SingleField = Exclude<FieldName, "account_ids">;

/** Format checks for a single value, per field. Text fields have none. */
function checkValue(name: SingleField, fields: Fields, ctx: ValidationContext): Issue[] {
  const f = fields[name];
  const value = f.value;
  const quote = f.source_quote;
  if (value === null) return [];

  switch (name) {
    case "invoice_number":
      return validateInvoiceNumber(value as string);
    case "amount":
    case "refund_amount":
      return validateAmount(value as { amount: number; currency: string }, quote);
    case "charge_date":
    case "occurred_at":
      return validateDate(value as string, quote, { sentAt: ctx.sentAt, pastEvent: true });
    case "deadline":
    case "effective_date":
      return validateDate(value as string, quote, { sentAt: ctx.sentAt });
    case "vat_number":
      return validateVat(value as string);
    case "iban":
      return validateIban(value as string);
    case "current_plan":
    case "requested_plan":
    case "plan_of_interest":
      return validatePlan(value as string);
    case "billing_frequency":
      return validateBillingFrequency(value as string);
    case "seats":
    case "team_size":
      return validateCount(value as number);
    case "update_type":
      return validateUpdateType(value as string);
    case "new_value": {
      const type = fields.update_type.value;
      return type === "billing_email" || type === "user_email" ? validateEmailAddress(value as string) : [];
    }
    case "customer_name":
    case "company_name":
    case "error_message":
      return [];
  }
}

function evidenceIssues(value: unknown, quote: string | null, missingReason: string | null): Issue[] {
  if (value === null) {
    return missingReason ? [] : [warning("missing_without_reason", "The value is missing and no reason was given.")];
  }
  return quote ? [] : [warning("quote_missing", "No source quote was given, so the value cannot be traced to the email.")];
}

function statusOf(present: boolean, issues: Issue[], hasAlternatives: boolean): FieldStatus {
  if (!present) return "missing";
  if (hasErrors(issues)) return "invalid";
  if (hasAlternatives) return "contradictory";
  return "valid";
}

export function validateExtraction(output: ExtractionOutput, ctx: ValidationContext): ValidationResult {
  const fields = {} as Record<FieldName, FieldResult>;

  for (const name of Object.keys(output.fields) as FieldName[]) {
    if (name === "account_ids") {
      const { values, missing_reason } = output.fields.account_ids;
      const issues = values.flatMap((v) => [...validateAccountId(v.value), ...evidenceIssues(v.value, v.source_quote, null)]);
      if (values.length === 0) issues.push(...evidenceIssues(null, null, missing_reason));
      fields[name] = { status: statusOf(values.length > 0, issues, false), issues };
      continue;
    }
    const f = output.fields[name];
    const issues = [...checkValue(name, output.fields, ctx), ...evidenceIssues(f.value, f.source_quote, f.missing_reason)];
    if (f.alternatives.length > 0) {
      const others = f.alternatives.map((a) => JSON.stringify(a.value)).join(", ");
      issues.push(warning("contradictory", `The email also mentions ${others} for this field: the operator must decide.`));
    }
    fields[name] = { status: statusOf(f.value !== null, issues, f.alternatives.length > 0), issues };
  }

  const usable = (name: FieldName) => fields[name].status === "valid" || fields[name].status === "contradictory";
  const unmetRequirements = requirementsFor(output).filter((req) => !req.anyOf.some(usable));

  return { fields, unmetRequirements, status: recordStatus(fields, unmetRequirements) };
}

/** Incomplete beats needs_review: a missing required value is the first thing to fix. */
export function recordStatus(fields: Record<FieldName, FieldResult>, unmetRequirements: readonly Requirement[]): RecordStatus {
  if (unmetRequirements.length > 0) return "incomplete";
  const anyIssue = Object.values(fields).some((f) => f.status !== "missing" && f.issues.length > 0);
  return anyIssue ? "needs_review" : "ready";
}
