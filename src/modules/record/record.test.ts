import { describe, expect, it } from "vitest";
import { ExtractionOutputSchema, type ExtractionOutput } from "@/modules/extraction/extraction.schema";
import { applyCorrections, buildRecord, correctionValueSchema, type Correction, type StoredExtraction } from "./record";

const ctx = {
  sentAt: "2026-03-14T09:12:00+01:00",
  sourceText: "Customer account: ACC-58307\nInvoice: INV-2026-0941\nIBAN: DE89370400440532013001",
  senderName: "Pieter Velskamp",
};
const missing = { value: null, source_quote: null, missing_reason: "not mentioned", alternatives: [] };

function output(): ExtractionOutput {
  const empty = Object.fromEntries(Object.keys(ExtractionOutputSchema.shape.fields.shape).map((n) => [n, missing]));
  return {
    intent: { primary: "refund_request", secondary: [], rationale: "Asks for money back." },
    summary: "Refund to a new bank account.",
    fields: {
      ...(empty as unknown as ExtractionOutput["fields"]),
      account_ids: { values: [{ value: "ACC-58307", source_quote: "Customer account: ACC-58307" }], missing_reason: null },
      invoice_number: { value: "INV-2026-0941", source_quote: "Invoice: INV-2026-0941", missing_reason: null, alternatives: [] },
      iban: { value: "DE89370400440532013001", source_quote: "IBAN: DE89370400440532013001", missing_reason: null, alternatives: [] },
    },
  };
}

const extraction = (out: ExtractionOutput | null): StoredExtraction => ({
  id: 1,
  emailId: "gen-205",
  createdAt: "2026-11-30T00:00:00Z",
  provider: "replay",
  model: "claude-sonnet-5-5",
  fingerprint: "f",
  stopReason: out ? "end_turn" : "refusal",
  rawOutput: out ? JSON.stringify(out) : null,
  output: out,
  error: out ? null : "The model declined the request.",
});

let nextId = 1;
const correction = (target: Correction["target"], value: unknown, kind: Correction["kind"] = "set"): Correction => ({
  id: nextId++,
  extractionId: 1,
  createdAt: "2026-11-30T00:00:00Z",
  kind,
  target,
  value,
  note: null,
});

describe("applyCorrections", () => {
  it("lets the latest correction of a target win", () => {
    const { output: out, origins } = applyCorrections(output(), [
      correction("iban", "DE00000000000000000000"),
      correction("iban", "DE89370400440532013000"),
    ]);
    expect(out.fields.iban.value).toBe("DE89370400440532013000");
    expect(origins).toEqual({ iban: "operator" });
  });

  it("keeps the model's original output untouched", () => {
    const original = output();
    applyCorrections(original, [correction("iban", null)]);
    expect(original.fields.iban.value).toBe("DE89370400440532013001");
  });

  it("corrects the intent", () => {
    const { output: out } = applyCorrections(output(), [
      correction("intent.primary", "account_update"),
      correction("intent.secondary", ["refund_request"]),
    ]);
    expect(out.intent).toMatchObject({ primary: "account_update", secondary: ["refund_request"] });
  });

  it("records a value removed by the operator as missing, with a reason", () => {
    const { output: out } = applyCorrections(output(), [correction("invoice_number", null)]);
    expect(out.fields.invoice_number).toMatchObject({ value: null, missing_reason: "removed by the operator" });
  });
});

describe("applyCorrections: revert", () => {
  it("puts the model's value back and counts the field as the model's again", () => {
    const { output: out, origins } = applyCorrections(output(), [
      correction("iban", "DE89370400440532013000"),
      correction("iban", null, "revert"),
    ]);
    expect(out.fields.iban).toEqual(output().fields.iban);
    expect(origins.iban).toBeUndefined();
  });

  it("can be followed by a new change", () => {
    const { output: out, origins } = applyCorrections(output(), [
      correction("iban", "A"),
      correction("iban", null, "revert"),
      correction("iban", "B"),
    ]);
    expect(out.fields.iban.value).toBe("B");
    expect(origins.iban).toBe("operator");
  });

  it("reverts intents too", () => {
    const { output: out, origins } = applyCorrections(output(), [
      correction("intent.primary", "billing_issue"),
      correction("intent.primary", null, "revert"),
    ]);
    expect(out.intent.primary).toBe("refund_request");
    expect(origins["intent.primary"]).toBeUndefined();
  });
});

describe("buildRecord", () => {
  it("is failed when the extraction has no output", () => {
    expect(buildRecord(extraction(null), [], ctx)).toMatchObject({ status: "failed", output: null, validation: null });
  });

  it("revalidates after a correction: fixing the IBAN makes the record ready", () => {
    expect(buildRecord(extraction(output()), [], ctx).status).toBe("needs_review");
    const fixed = buildRecord(extraction(output()), [correction("iban", "DE89370400440532013000")], ctx);
    expect(fixed.validation?.fields.iban.status).toBe("valid");
    expect(fixed.status).toBe("ready");
  });

  it("does not ask an operator value for a source quote", () => {
    const record = buildRecord(extraction(output()), [correction("customer_name", "Velskamp Research")], ctx);
    expect(record.validation?.fields.customer_name.issues).toEqual([]);
  });

  it("still applies format checks to operator values", () => {
    const record = buildRecord(extraction(output()), [correction("iban", "not an iban")], ctx);
    expect(record.validation?.fields.iban.status).toBe("invalid");
  });
});

describe("correctionValueSchema", () => {
  it("accepts values shaped like the target field and rejects others", () => {
    expect(correctionValueSchema("refund_amount").safeParse({ amount: 237.5, currency: "EUR" }).success).toBe(true);
    expect(correctionValueSchema("refund_amount").safeParse("237,50").success).toBe(false);
    expect(correctionValueSchema("intent.primary").safeParse("complaint").success).toBe(false);
  });
});
