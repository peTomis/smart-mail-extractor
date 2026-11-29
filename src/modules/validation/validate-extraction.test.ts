import { describe, expect, it } from "vitest";
import { ExtractionOutputSchema, type ExtractionOutput, type Intent } from "@/modules/extraction/extraction.schema";
import { validateExtraction } from "./validate-extraction";

const sentAt = "2026-03-14T09:12:00+01:00";

type Fields = ExtractionOutput["fields"];
const missing = { value: null, source_quote: null, missing_reason: "not mentioned", alternatives: [] };
const present = <T>(value: T, source_quote: string, alternatives: { value: T; source_quote: string }[] = []) => ({
  value,
  source_quote,
  missing_reason: null,
  alternatives,
});

/** An output where every field is missing, with the given intent and fields filled in. */
function output(primary: Intent, filled: Partial<Fields> = {}): ExtractionOutput {
  const empty = Object.fromEntries(Object.keys(ExtractionOutputSchema.shape.fields.shape).map((n) => [n, missing]));
  return {
    intent: { primary, secondary: [], rationale: "test" },
    summary: "test",
    fields: { ...(empty as unknown as Fields), account_ids: { values: [], missing_reason: "not mentioned" }, ...filled },
  };
}

const account = { account_ids: { values: [{ value: "ACC-73018", source_quote: "Account ACC-73018." }], missing_reason: null } };

describe("validateExtraction", () => {
  it("is ready when required fields are present and every check passes", () => {
    const result = validateExtraction(
      output("refund_request", { ...account, refund_amount: present({ amount: 89, currency: "EUR" }, "89,00 EUR") }),
      { sentAt },
    );
    expect(result.status).toBe("ready");
    expect(result.fields.refund_amount.status).toBe("valid");
    expect(result.fields.iban.status).toBe("missing");
  });

  it("is incomplete when a required field is missing, and names the requirement", () => {
    const result = validateExtraction(output("refund_request", account), { sentAt });
    expect(result.status).toBe("incomplete");
    expect(result.unmetRequirements).toEqual([{ anyOf: ["invoice_number", "refund_amount"] }]);
  });

  it("does not count an invalid value as satisfying a requirement", () => {
    const result = validateExtraction(
      output("cancellation", { account_ids: { values: [{ value: "73018", source_quote: "account 73018" }], missing_reason: null } }),
      { sentAt },
    );
    expect(result.fields.account_ids.status).toBe("invalid");
    expect(result.status).toBe("incomplete");
  });

  it("marks a field with conflicting values as contradictory and asks for review", () => {
    const result = validateExtraction(
      output("refund_request", {
        ...account,
        invoice_number: present("INV-2026-0318", "refund invoice INV-2026-0318"),
        charge_date: present("2026-02-26", "It was definitely the 26th of February", [
          { value: "2026-02-24", source_quote: "one successful payment on 24/02/2026" },
        ]),
      }),
      { sentAt },
    );
    expect(result.fields.charge_date.status).toBe("contradictory");
    expect(result.status).toBe("needs_review");
  });

  it("marks an IBAN with a wrong checksum as invalid", () => {
    const result = validateExtraction(
      output("refund_request", {
        ...account,
        invoice_number: present("INV-2026-0941", "Invoice: INV-2026-0941"),
        iban: present("DE89370400440532013001", "IBAN: DE89370400440532013001"),
      }),
      { sentAt },
    );
    expect(result.fields.iban).toMatchObject({ status: "invalid", issues: [{ code: "iban_checksum" }] });
    expect(result.status).toBe("needs_review");
  });

  it("requires the IBAN, not new_value, for a bank account update", () => {
    const result = validateExtraction(
      output("account_update", {
        ...account,
        update_type: present("bank_account", "update the bank account"),
        new_value: present("see attached", "see attached"),
      }),
      { sentAt },
    );
    expect(result.unmetRequirements).toEqual([{ anyOf: ["iban"] }]);
  });

  it("checks new_value as an email address when the update is a billing email", () => {
    const result = validateExtraction(
      output("account_update", {
        ...account,
        update_type: present("billing_email", "change where you send invoices"),
        new_value: present("amministrazione@example", "to amministrazione@example"),
      }),
      { sentAt },
    );
    expect(result.fields.new_value.status).toBe("invalid");
    expect(result.status).toBe("incomplete");
  });

  it("warns when a value has no source quote, or a missing value has no reason", () => {
    const result = validateExtraction(
      output("how_to_question", {
        customer_name: { value: "Laura", source_quote: null, missing_reason: null, alternatives: [] },
        company_name: { value: null, source_quote: null, missing_reason: null, alternatives: [] },
      }),
      { sentAt },
    );
    expect(result.fields.customer_name.issues.map((i) => i.code)).toEqual(["quote_missing"]);
    expect(result.fields.company_name.issues.map((i) => i.code)).toEqual(["missing_without_reason"]);
    expect(result.status).toBe("needs_review");
  });
});
