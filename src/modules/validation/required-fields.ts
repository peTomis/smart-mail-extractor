import type { ExtractionOutput, FieldName, Intent } from "@/modules/extraction/extraction.schema";

/**
 * A requirement is satisfied when at least one of its fields has a usable value
 * (present and not invalid). Requirements are data, not scattered conditions, so
 * that the table below can be compared line by line with the README
 * ("Required fields").
 */
export type Requirement = { anyOf: readonly FieldName[] };

const ACCOUNT: Requirement = { anyOf: ["account_ids"] };

const REQUIRED: Partial<Record<Intent, readonly Requirement[]>> = {
  billing_issue: [{ anyOf: ["account_ids", "invoice_number"] }],
  refund_request: [ACCOUNT, { anyOf: ["invoice_number", "refund_amount"] }],
  subscription_change: [ACCOUNT, { anyOf: ["requested_plan", "billing_frequency", "seats"] }],
  cancellation: [ACCOUNT],
  technical_issue: [ACCOUNT],
};

/** Where the new value of an account update goes, depending on its type. */
export function newValueField(updateType: string | null): FieldName {
  if (updateType === "bank_account") return "iban";
  if (updateType === "vat_number") return "vat_number";
  return "new_value";
}

/** Requirements for the primary intent. Secondary intents add no requirements. */
export function requirementsFor(output: ExtractionOutput): readonly Requirement[] {
  const intent = output.intent.primary;
  if (intent === "account_update") {
    const updateType = output.fields.update_type.value;
    return [ACCOUNT, { anyOf: ["update_type"] }, { anyOf: [newValueField(updateType)] }];
  }
  return REQUIRED[intent] ?? [];
}
