import { z } from "zod";

/*
 * The contract between the LLM and the rest of the app.
 *
 * Two kinds of schema live here:
 *
 * 1. Closed lists (intents, plans, …): the domain vocabulary, shared by prompt,
 *    validation and UI.
 * 2. ExtractionOutputSchema: the shape the model must return, sent to the API as
 *    a structured output.
 *
 * The output schema checks SHAPE, not CONTENT. Values that have a format
 * (account IDs, IBANs, dates, plans) are plain strings here, and their format is
 * checked by modules/validation. Reason: a malformed value must reach the
 * operator as a flagged field; if the schema rejected it, the whole response
 * would be discarded and the operator would see nothing.
 */

// ---------------------------------------------------------------- vocabulary

export const INTENTS = [
  "billing_issue",
  "refund_request",
  "subscription_change",
  "cancellation",
  "account_access",
  "account_update",
  "technical_issue",
  "how_to_question",
  "feature_request",
  "sales_inquiry",
  "legal_compliance",
  "security_report",
  "no_action",
  "other",
] as const;
export const IntentSchema = z.enum(INTENTS);
export type Intent = z.infer<typeof IntentSchema>;

/** When to use each intent. Same wording as the README ("Intents"); used in the prompt. */
export const INTENT_DEFINITIONS: Record<Intent, string> = {
  billing_issue: "questions or disputes a charge, invoice, payment, VAT or credit note",
  refund_request: "explicitly asks for money back",
  subscription_change: "wants to change plan, billing frequency, seats or trial period",
  cancellation: "wants to cancel the subscription, or to revoke a scheduled cancellation",
  account_access: "cannot log in: password, two-factor authentication, ownership of the account",
  account_update:
    "wants stored data changed: company details, billing email, payment method, bank account, VAT number, communication preferences",
  technical_issue: "reports unexpected behaviour or a malfunction (bug, error, outage)",
  how_to_question: "asks how to perform an action, use a feature or configure the product",
  feature_request: "explicitly suggests, requests or expresses a need for new functionality",
  sales_inquiry: "is a prospect: pricing before buying, quotes, demos, tenders",
  legal_compliance:
    "raises a legal or compliance matter: data protection rights (GDPR), compliance documents (DPA, vendor or insurance questionnaires), intellectual property, terms of service",
  security_report: "reports unauthorized access, exposed data or a suspected fraudulent invoice",
  no_action: "sends a message that needs no handling: bounces, auto-replies, spam, unsolicited offers, plain feedback",
  other: "sends a genuine message outside all the above (partnerships, job applications, research requests)",
};

export const PLANS = ["Starter", "Pro", "Business"] as const;
export const BILLING_FREQUENCIES = ["monthly", "yearly"] as const;
export const UPDATE_TYPES = [
  "company_details",
  "billing_email",
  "payment_method",
  "bank_account",
  "vat_number",
  "user_email",
  "communication_preferences",
  "other",
] as const;

// ---------------------------------------------------------------- field shape

/**
 * Every extracted field carries its evidence, so that validation can check it
 * against the email text (grounding) and the operator can see where it came from.
 */
function field<T extends z.ZodType>(value: T, description: string) {
  return z
    .object({
      value: value.nullable().describe("The normalised value, or null if the email does not contain it."),
      source_quote: z
        .string()
        .nullable()
        .describe(
          "Exact, contiguous excerpt of the email that supports the value, copied character for character. It may show the value as originally written (e.g. 'yesterday', '1.234,50 €'). Null when value is null and there are no alternatives.",
        ),
      missing_reason: z
        .string()
        .nullable()
        .describe("When value is null: why (e.g. 'not mentioned', 'ambiguous', 'conflicting values'). Never estimate a missing value."),
      alternatives: z
        .array(z.object({ value, source_quote: z.string() }))
        .describe(
          "Other, conflicting values for the same field and the same role found in the email (e.g. two different dates for the same charge). Empty if none.",
        ),
    })
    .describe(description);
}

const text = z.string();
const date = z.string().describe("ISO date YYYY-MM-DD.");
const amount = z.object({
  amount: z.number().describe("Numeric amount, e.g. 1234.5 for '1.234,50 €'."),
  currency: z
    .string()
    .nullable()
    .describe("ISO 4217 code of the currency written in the email (€ or euro → EUR, £ → GBP, $ → USD). Null if no currency is written."),
});
const count = z.number().describe("A whole number.");

// ---------------------------------------------------------------- model output

export const ExtractionOutputSchema = z.object({
  intent: z.object({
    primary: IntentSchema.describe("The main request the operator has to handle."),
    secondary: z.array(IntentSchema).describe("Other requests explicitly made in the same email. Empty if none."),
    rationale: z.string().describe("One sentence explaining the choice of primary intent."),
  }),
  summary: z
    .string()
    .describe("One line for the operator's inbox list. Must not contain data absent from the email."),
  fields: z.object({
    // common to all intents
    customer_name: field(text, "Name of the person writing."),
    company_name: field(text, "Company the sender writes for."),
    account_ids: z
      .object({
        values: z.array(z.object({ value: text, source_quote: z.string() })),
        missing_reason: z.string().nullable(),
      })
      .describe("Tallyo account IDs (format ACC-12345). Several when the sender manages several accounts."),
    deadline: field(date, "A date by which the sender needs an answer or an action."),

    // billing_issue, refund_request
    invoice_number: field(text, "Tallyo invoice number (format INV-2026-0042)."),
    amount: field(amount, "Amount charged or disputed (billing_issue)."),
    refund_amount: field(amount, "Amount the sender wants back (refund_request)."),
    charge_date: field(date, "Date of the charge or payment in question."),
    vat_number: field(text, "EU VAT number, as written."),
    iban: field(text, "IBAN, as written."),

    // subscription_change, cancellation, sales_inquiry
    current_plan: field(text, "Current plan: Starter, Pro or Business."),
    requested_plan: field(text, "Requested plan: Starter, Pro or Business."),
    plan_of_interest: field(text, "Plan a prospect is interested in: Starter, Pro or Business."),
    billing_frequency: field(text, "Requested billing frequency: monthly or yearly."),
    seats: field(count, "Number of seats or users requested."),
    team_size: field(count, "Size of a prospect's team."),
    effective_date: field(date, "When a requested change or cancellation should take effect."),

    // account_update
    update_type: field(text, `What stored data should change: ${UPDATE_TYPES.join(", ")}.`),
    new_value: field(text, "The new value, unless it is an IBAN or VAT number (use iban / vat_number)."),

    // technical_issue
    error_message: field(text, "Error message, copied verbatim."),
    occurred_at: field(date, "When the problem happened."),
  }),
});

export type ExtractionOutput = z.infer<typeof ExtractionOutputSchema>;
export type FieldName = keyof ExtractionOutput["fields"];

// ---------------------------------------------------------------- fields per intent

/** Fields relevant to every intent. */
export const COMMON_FIELDS = ["customer_name", "company_name", "account_ids", "deadline"] as const satisfies readonly FieldName[];

/** Intent-specific fields, as documented in the README ("Extracted fields"). */
export const FIELDS_BY_INTENT: Record<Intent, readonly FieldName[]> = {
  billing_issue: ["invoice_number", "amount", "charge_date", "vat_number"],
  refund_request: ["invoice_number", "refund_amount", "charge_date", "iban"],
  subscription_change: ["current_plan", "requested_plan", "billing_frequency", "seats", "effective_date"],
  cancellation: ["effective_date"],
  account_access: [],
  account_update: ["update_type", "new_value", "iban", "vat_number"],
  technical_issue: ["error_message", "occurred_at"],
  how_to_question: [],
  feature_request: [],
  sales_inquiry: ["team_size", "plan_of_interest"],
  legal_compliance: [],
  security_report: [],
  no_action: [],
  other: [],
};
