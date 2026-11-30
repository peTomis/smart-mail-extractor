import { describe, expect, it } from "vitest";
import { ExtractionOutputSchema, type ExtractionOutput, type Intent } from "@/modules/extraction/extraction.schema";
import { validateExtraction } from "./validate-extraction";

/** The email every quote below comes from. */
const sourceText = [
  "Hello, it was definitely the 26th of February, not the 24th.",
  "Both transactions were for 89,00 EUR. Please refund invoice INV-2026-0318.",
  "Account ACC-73018. IBAN: DE89370400440532013001.",
  "Please update the bank account. Change where you send invoices to amministrazione@example.",
  "I believe the payment was made on either 12 November or 13 November.",
  "We were charged 49 last week.",
  "Laura",
  "We would like annual billing for fifteen seats, and a team of 1.200 people.",
  "> one successful payment on 24/02/2026",
].join("\n");
const ctx = { sentAt: "2026-03-14T09:12:00+01:00", sourceText, senderName: "Laura Benvenuti" };

type Fields = ExtractionOutput["fields"];
const missing = { value: null, source_quote: null, missing_reason: "not mentioned", alternatives: [] };
const present = <T>(value: T, source_quote: string, alternatives: { value: T; source_quote: string }[] = []) => ({
  value,
  source_quote,
  missing_reason: null,
  alternatives,
});

/** An output where every field is missing, with the given intent and fields filled in. */
function output(primary: Intent, filled: Partial<Fields> = {}, secondary: Intent[] = []): ExtractionOutput {
  const empty = Object.fromEntries(Object.keys(ExtractionOutputSchema.shape.fields.shape).map((n) => [n, missing]));
  return {
    intent: { primary, secondary, rationale: "test" },
    summary: "test",
    fields: { ...(empty as unknown as Fields), account_ids: { values: [], missing_reason: "not mentioned" }, ...filled },
  };
}

const account = { account_ids: { values: [{ value: "ACC-73018", source_quote: "Account ACC-73018." }], missing_reason: null } };

describe("validateExtraction", () => {
  it("is ready when required fields are present and every check passes", () => {
    const result = validateExtraction(
      output("refund_request", { ...account, refund_amount: present({ amount: 89, currency: "EUR" }, "89,00 EUR") }),
      ctx,
    );
    expect(result.status).toBe("ready");
    expect(result.fields.refund_amount.status).toBe("valid");
    expect(result.fields.iban.status).toBe("missing");
  });

  it("is incomplete when a required field is missing, and names the requirement", () => {
    const result = validateExtraction(output("refund_request", account), ctx);
    expect(result.status).toBe("incomplete");
    expect(result.unmetRequirements).toEqual([{ anyOf: ["invoice_number", "refund_amount"] }]);
  });

  it("does not count an invalid value as satisfying a requirement", () => {
    const result = validateExtraction(
      output("cancellation", { account_ids: { values: [{ value: "73018", source_quote: "ACC-73018" }], missing_reason: null } }),
      ctx,
    );
    expect(result.fields.account_ids.status).toBe("invalid");
    expect(result.status).toBe("incomplete");
  });

  it("marks a field with conflicting values as contradictory and asks for review", () => {
    const result = validateExtraction(
      output("refund_request", {
        ...account,
        invoice_number: present("INV-2026-0318", "refund invoice INV-2026-0318"),
        charge_date: present("2026-02-26", "it was definitely the 26th of February", [
          { value: "2026-02-24", source_quote: "one successful payment on 24/02/2026" },
        ]),
      }),
      ctx,
    );
    expect(result.fields.charge_date.status).toBe("contradictory");
    expect(result.status).toBe("needs_review");
  });

  it("keeps a conflict without a chosen value as contradictory, and does not let it satisfy a requirement", () => {
    const result = validateExtraction(
      output("refund_request", {
        invoice_number: present("INV-2026-0318", "refund invoice INV-2026-0318"),
        charge_date: {
          value: null,
          source_quote: null,
          missing_reason: "the sender is unsure between two dates",
          alternatives: [
            { value: "2025-11-12", source_quote: "either 12 November" },
            { value: "2025-11-13", source_quote: "13 November" },
          ],
        },
      }),
      ctx,
    );
    expect(result.fields.charge_date.status).toBe("contradictory");
  });

  it("marks a value whose quote is not in the email as invalid: it may be invented", () => {
    const result = validateExtraction(
      output("refund_request", { ...account, invoice_number: present("INV-2026-0999", "Invoice INV-2026-0999") }),
      ctx,
    );
    expect(result.fields.invoice_number).toMatchObject({ status: "invalid", issues: [{ code: "quote_not_in_email" }] });
    expect(result.status).toBe("incomplete");
  });

  it("tolerates whitespace differences in quotes, but not other changes", () => {
    const ok = validateExtraction(output("refund_request", { ...account, refund_amount: present({ amount: 89, currency: "EUR" }, "Both  transactions\nwere for 89,00 EUR") }), ctx);
    expect(ok.fields.refund_amount.status).toBe("valid");
    const changed = validateExtraction(output("refund_request", { ...account, refund_amount: present({ amount: 89, currency: "EUR" }, "both transactions were for 89,00 EUR") }), ctx);
    expect(changed.fields.refund_amount.status).toBe("invalid");
  });

  it("checks the quotes of alternatives too", () => {
    const result = validateExtraction(
      output("refund_request", {
        ...account,
        invoice_number: present("INV-2026-0318", "refund invoice INV-2026-0318", [{ value: "INV-2026-0319", source_quote: "invoice INV-2026-0319" }]),
      }),
      ctx,
    );
    expect(result.fields.invoice_number.status).toBe("invalid");
  });

  it("marks an IBAN with a wrong checksum as invalid", () => {
    const result = validateExtraction(
      output("refund_request", {
        ...account,
        invoice_number: present("INV-2026-0318", "refund invoice INV-2026-0318"),
        iban: present("DE89370400440532013001", "IBAN: DE89370400440532013001"),
      }),
      ctx,
    );
    expect(result.fields.iban).toMatchObject({ status: "invalid", issues: [{ code: "iban_checksum" }] });
    expect(result.status).toBe("needs_review");
  });

  it("warns, and does not assume euro, when an amount has no currency", () => {
    const result = validateExtraction(
      output("billing_issue", { ...account, amount: present({ amount: 49, currency: null }, "We were charged 49 last week.") }),
      ctx,
    );
    expect(result.fields.amount.issues.map((i) => i.code)).toEqual(["amount_currency_missing"]);
    expect(result.status).toBe("needs_review");
  });

  it("requires the IBAN, not new_value, for a bank account update", () => {
    const result = validateExtraction(
      output("account_update", {
        ...account,
        update_type: present("bank_account", "Please update the bank account."),
        new_value: present("see below", "Please update the bank account."),
      }),
      ctx,
    );
    expect(result.unmetRequirements).toEqual([{ anyOf: ["iban"] }]);
  });

  it("checks new_value as an email address when the update is a billing email", () => {
    const result = validateExtraction(
      output("account_update", {
        ...account,
        update_type: present("billing_email", "Change where you send invoices"),
        new_value: present("amministrazione@example", "to amministrazione@example"),
      }),
      ctx,
    );
    expect(result.fields.new_value.status).toBe("invalid");
    expect(result.status).toBe("incomplete");
  });

  it("warns when the primary intent is repeated among the secondary ones", () => {
    const result = validateExtraction(output("how_to_question", {}, ["how_to_question", "feature_request"]), ctx);
    expect(result.issues.map((i) => i.code)).toEqual(["intent_repeated"]);
    expect(result.status).toBe("needs_review");
  });

  it("warns when a value has no source quote, or a missing value has no reason", () => {
    const result = validateExtraction(
      output("how_to_question", {
        customer_name: { value: "Laura", source_quote: null, missing_reason: null, alternatives: [] },
        company_name: { value: null, source_quote: null, missing_reason: null, alternatives: [] },
      }),
      ctx,
    );
    expect(result.fields.customer_name.issues.map((i) => i.code)).toEqual(["quote_missing"]);
    expect(result.fields.company_name.issues.map((i) => i.code)).toEqual(["missing_without_reason"]);
    expect(result.status).toBe("needs_review");
  });

  it("asks for a missing reason only on fields relevant to the email's intents", () => {
    const noReason = { value: null, source_quote: null, missing_reason: null, alternatives: [] };
    const result = validateExtraction(output("account_access", { iban: noReason, deadline: noReason }), ctx);
    // iban means nothing for a login problem; deadline is common to every intent
    expect(result.fields.iban.issues).toEqual([]);
    expect(result.fields.deadline.issues.map((i) => i.code)).toEqual(["missing_without_reason"]);
  });

  it("counts secondary intents as relevant too", () => {
    const noReason = { value: null, source_quote: null, missing_reason: null, alternatives: [] };
    const result = validateExtraction(output("cancellation", { iban: noReason }, ["refund_request"]), ctx);
    expect(result.fields.iban.issues.map((i) => i.code)).toEqual(["missing_without_reason"]);
  });
});

describe("conflicting alternatives", () => {
  it("are format-checked too, as warnings: the field stays contradictory", () => {
    const result = validateExtraction(
      output("account_update", {
        ...account,
        iban: {
          value: null,
          source_quote: null,
          missing_reason: "two IBANs",
          // the IBAN in the email has a wrong checksum (the valid example ends in 000)
          alternatives: [{ value: "DE89370400440532013001", source_quote: "IBAN: DE89370400440532013001" }],
        },
      }),
      ctx,
    );
    const iban = result.fields.iban;
    expect(iban.status).toBe("contradictory");
    expect(iban.issues.every((i) => i.severity === "warning")).toBe(true);
    const checksum = iban.issues.find((i) => i.code === "iban_checksum");
    expect(checksum?.message).toMatch(/^The alternative "DE89370400440532013001": /);
  });
});

describe("copied values must appear in their own quote", () => {
  const codes = (result: ReturnType<typeof validateExtraction>, field: keyof Fields) => result.fields[field].issues.map((i) => i.code);

  it("rejects a name that is neither in its genuine quote nor in the sender's name", () => {
    const result = validateExtraction(output("how_to_question", { customer_name: present("Invented Person", "Laura") }), ctx);
    expect(codes(result, "customer_name")).toEqual(["value_not_in_quote"]);
    expect(result.fields.customer_name.status).toBe("invalid");
    expect(result.status).toBe("needs_review");
  });

  it("accepts a first name from the signature completed with the sender's full name", () => {
    const result = validateExtraction(output("how_to_question", { customer_name: present("Laura Benvenuti", "Laura") }), ctx);
    expect(result.fields.customer_name.issues).toEqual([]);
  });

  it("applies to company names, error messages and plans", () => {
    const result = validateExtraction(
      output("subscription_change", {
        ...account,
        company_name: present("Invented Ltd", "Account ACC-73018."),
        error_message: present("Error 500", "We were charged 49 last week."),
        requested_plan: present("Business", "Account ACC-73018."),
      }),
      ctx,
    );
    expect(codes(result, "company_name")).toEqual(["value_not_in_quote"]);
    expect(codes(result, "error_message")).toEqual(["value_not_in_quote"]);
    expect(codes(result, "requested_plan")).toEqual(["value_not_in_quote"]);
  });

  it("applies to new_value when it is copied (an email address), not when it describes the change", () => {
    const copied = validateExtraction(
      output("account_update", {
        ...account,
        update_type: present("billing_email", "Change where you send invoices"),
        new_value: present("billing@invented.example", "Change where you send invoices"),
      }),
      ctx,
    );
    expect(codes(copied, "new_value")).toContain("value_not_in_quote");

    const described = validateExtraction(
      output("account_update", {
        ...account,
        update_type: present("communication_preferences", "Please update the bank account."),
        new_value: present("Stop marketing emails", "Please update the bank account."),
      }),
      ctx,
    );
    expect(codes(described, "new_value")).toEqual([]);
  });

  it("accepts an interpreted billing frequency only when its quote says so", () => {
    const quote = "We would like annual billing for fifteen seats, and a team of 1.200 people.";
    const supported = validateExtraction(output("subscription_change", { ...account, billing_frequency: present("yearly", quote) }), ctx);
    expect(supported.fields.billing_frequency.issues).toEqual([]);
    const unsupported = validateExtraction(output("subscription_change", { ...account, billing_frequency: present("monthly", quote) }), ctx);
    expect(codes(unsupported, "billing_frequency")).toEqual(["value_not_in_quote"]);
  });

  it("accepts a count written in digits or in words, and rejects one that is not in the quote", () => {
    const quote = "We would like annual billing for fifteen seats, and a team of 1.200 people.";
    const result = validateExtraction(
      output("subscription_change", { ...account, seats: present(15, quote), team_size: present(1200, quote) }),
      ctx,
    );
    expect(result.fields.seats.issues).toEqual([]);
    expect(result.fields.team_size.issues).toEqual([]);
    const invented = validateExtraction(output("subscription_change", { ...account, seats: present(16, quote) }), ctx);
    expect(codes(invented, "seats")).toEqual(["value_not_in_quote"]);
  });
});
