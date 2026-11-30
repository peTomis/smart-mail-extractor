import { z } from "zod";

/*
 * The contract between the LLM and the rest of the app.
 *
 * Three kinds of schema live here:
 *
 * 1. Closed lists (intents, plans, …): the domain vocabulary, shared by prompt,
 *    validation and UI.
 * 2. ExtractionOutputSchema: the extraction as the rest of the app sees it
 *    (validation, record, persistence, UI). Every field is
 *    { value, source_quote, missing_reason, alternatives }.
 * 3. ModelOutputSchema: what the model must return, sent to the API as a
 *    structured output. Same content, different shape: one flat list of
 *    { field, value, currency, source_quote, current } entries, and one list of
 *    reasons for missing values. Reason: the API rejects large schemas
 *    ("compiled grammar is too large"). The domain shape repeats a nullable
 *    structure for each of the 21 fields and is rejected; even 10 fields with a
 *    typed list each are. A single list, whose entry is defined once, is accepted.
 *    The price: values are text, and amounts and counts are converted to numbers
 *    in code. fromModelOutput() (from-model-output.ts) turns 3 into 2.
 *
 * Both schemas check SHAPE, not CONTENT. Values that have a format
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
 * - value: the normalised value, or null if the email does not contain it;
 * - source_quote: exact excerpt of the email that supports the value;
 * - missing_reason: when value is null, why (never an estimate);
 * - alternatives: other, conflicting values for the same field and role.
 */
function field<T extends z.ZodType>(value: T) {
  return z.object({
    value: value.nullable(),
    source_quote: z.string().nullable(),
    missing_reason: z.string().nullable(),
    alternatives: z.array(z.object({ value, source_quote: z.string() })),
  });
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

// ---------------------------------------------------------------- extraction (domain shape)

const IntentResultSchema = z.object({
  primary: IntentSchema.describe("The main request the operator has to handle."),
  secondary: z.array(IntentSchema).describe("Other requests explicitly made in the same email. Empty if none."),
  rationale: z.string().describe("One sentence explaining the choice of primary intent."),
});

const SummarySchema = z
  .string()
  .describe("One line for the operator's inbox list. Must not contain data absent from the email.");

export const ExtractionOutputSchema = z.object({
  intent: IntentResultSchema,
  summary: SummarySchema,
  fields: z.object({
    // common to all intents
    customer_name: field(text),
    company_name: field(text),
    account_ids: z.object({
      values: z.array(z.object({ value: text, source_quote: z.string() })),
      missing_reason: z.string().nullable(),
    }),
    deadline: field(date),

    // billing_issue, refund_request
    invoice_number: field(text),
    amount: field(amount),
    refund_amount: field(amount),
    charge_date: field(date),
    vat_number: field(text),
    iban: field(text),

    // subscription_change, cancellation, sales_inquiry
    current_plan: field(text),
    requested_plan: field(text),
    plan_of_interest: field(text),
    billing_frequency: field(text),
    seats: field(count),
    team_size: field(count),
    effective_date: field(date),

    // account_update
    update_type: field(text),
    new_value: field(text),

    // technical_issue
    error_message: field(text),
    occurred_at: field(date),
  }),
});

export type ExtractionOutput = z.infer<typeof ExtractionOutputSchema>;
export type FieldName = keyof ExtractionOutput["fields"];

// ---------------------------------------------------------------- model output (sent to the API)

export const FieldNameSchema = ExtractionOutputSchema.shape.fields.keyof();

/** What each field means. Shown to the model in the prompt (see prompt.ts). */
export const FIELD_DESCRIPTIONS: Record<FieldName, string> = {
  customer_name: "name of the person writing",
  company_name: "company the sender writes for",
  account_ids: "Tallyo account IDs (format ACC-12345); one entry per ID when the sender manages several accounts",
  deadline: "a date by which the sender needs an answer or an action",
  invoice_number: "Tallyo invoice number (format INV-2026-0042)",
  amount: "amount charged or disputed (billing_issue)",
  refund_amount: "amount the sender wants back (refund_request)",
  charge_date: "date of the charge or payment in question",
  vat_number: "EU VAT number, as written",
  iban: "IBAN, as written",
  current_plan: "current plan: Starter, Pro or Business",
  requested_plan: "requested plan: Starter, Pro or Business",
  plan_of_interest: "plan a prospect is interested in: Starter, Pro or Business",
  billing_frequency: "requested billing frequency: monthly or yearly",
  seats: "number of seats or users requested",
  team_size: "size of a prospect's team",
  effective_date: "when a requested change or cancellation should take effect",
  update_type: `what stored data should change: ${UPDATE_TYPES.join(", ")}`,
  new_value: "the new value, unless it is an IBAN or VAT number (use iban / vat_number)",
  error_message: "error message, copied verbatim",
  occurred_at: "when the problem happened",
};

/** What kind of value each field holds: decides how it is parsed and edited. */
export type FieldKind = "text" | "date" | "amount" | "count" | "list";
export const FIELD_KINDS: Record<FieldName, FieldKind> = {
  customer_name: "text",
  company_name: "text",
  account_ids: "list",
  deadline: "date",
  invoice_number: "text",
  amount: "amount",
  refund_amount: "amount",
  charge_date: "date",
  vat_number: "text",
  iban: "text",
  current_plan: "text",
  requested_plan: "text",
  plan_of_interest: "text",
  billing_frequency: "text",
  seats: "count",
  team_size: "count",
  effective_date: "date",
  update_type: "text",
  new_value: "text",
  error_message: "text",
  occurred_at: "date",
};

export const ModelOutputSchema = z.object({
  intent: IntentResultSchema,
  summary: SummarySchema,
  fields: z
    .array(
      z.object({
        field: FieldNameSchema,
        value: z
          .string()
          .describe(
            "The normalised value as text: dates as YYYY-MM-DD, amounts and counts as plain numbers with a dot for decimals (1234.5), everything else as written.",
          ),
        currency: z
          .string()
          .nullable()
          .describe("Only for amount and refund_amount: the ISO 4217 code of the currency written in the email. Null for other fields, or if no currency is written."),
        source_quote: z
          .string()
          .describe(
            "Exact, contiguous excerpt of the email that supports the value, copied character for character. It may show the value as originally written (e.g. 'yesterday', '1.234,50 €').",
          ),
        current: z
          .boolean()
          .describe("True for the value the sender currently asserts. With conflicting values for the same field and no clear current one, false for all."),
      }),
    )
    .describe("One entry per value found in the email. A field the email does not give has no entry."),
  missing: z
    .array(
      z.object({
        field: FieldNameSchema,
        reason: z.string().describe("Why (e.g. 'not mentioned', 'ambiguous', 'conflicting values'). Never estimate a missing value."),
      }),
    )
    .describe("One entry for each field with no current value (no entry, or conflicting entries none of which is current), saying why."),
});

export type ModelOutput = z.infer<typeof ModelOutputSchema>;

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
