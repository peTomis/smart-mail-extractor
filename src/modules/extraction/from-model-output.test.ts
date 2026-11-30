import { describe, expect, it } from "vitest";
import type { ModelOutput } from "./extraction.schema";
import { fromModelOutput } from "./from-model-output";

type Entry = ModelOutput["fields"][number];

/** One entry of the model's list; current and no currency unless said otherwise. */
const entry = (field: Entry["field"], value: string, source_quote: string, extra: Partial<Entry> = {}): Entry => ({
  field,
  value,
  currency: null,
  source_quote,
  current: true,
  ...extra,
});

/** A model answer with the given entries and missing reasons. */
function answer(fields: Entry[] = [], missing: ModelOutput["missing"] = []): ModelOutput {
  return {
    intent: { primary: "refund_request", secondary: [], rationale: "Asks for money back." },
    summary: "Refund for a duplicate charge.",
    fields,
    missing,
  };
}

describe("fromModelOutput", () => {
  it("turns one current entry into the value", () => {
    const out = fromModelOutput(answer([entry("invoice_number", "INV-2026-0042", "INV-2026-0042")]));
    expect(out.fields.invoice_number).toEqual({
      value: "INV-2026-0042",
      source_quote: "INV-2026-0042",
      missing_reason: null,
      alternatives: [],
    });
  });

  it("keeps a missing value null, with the reason given in the missing list", () => {
    const out = fromModelOutput(answer([], [{ field: "iban", reason: "not mentioned" }]));
    expect(out.fields.iban).toEqual({ value: null, source_quote: null, missing_reason: "not mentioned", alternatives: [] });
  });

  it("never makes up a reason: without one, missing_reason stays null (validation flags it)", () => {
    expect(fromModelOutput(answer()).fields.iban.missing_reason).toBeNull();
  });

  it("keeps a resolved conflict: the current value, the others as alternatives (gen-003)", () => {
    const out = fromModelOutput(
      answer([
        entry("charge_date", "2026-02-24", "24/02/2026", { current: false }),
        entry("charge_date", "2026-02-26", "the 26th of February"),
      ]),
    );
    expect(out.fields.charge_date).toEqual({
      value: "2026-02-26",
      source_quote: "the 26th of February",
      missing_reason: null,
      alternatives: [{ value: "2026-02-24", source_quote: "24/02/2026" }],
    });
  });

  it("keeps an unresolved conflict open: no value, every entry as an alternative, with the reason", () => {
    const out = fromModelOutput(
      answer(
        [
          entry("effective_date", "2026-11-12", "the 12th", { current: false }),
          entry("effective_date", "2026-11-13", "or the 13th", { current: false }),
        ],
        [{ field: "effective_date", reason: "two dates, neither confirmed" }],
      ),
    );
    expect(out.fields.effective_date.value).toBeNull();
    expect(out.fields.effective_date.alternatives).toHaveLength(2);
    expect(out.fields.effective_date.missing_reason).toBe("two dates, neither confirmed");
  });

  it("does not choose when several entries are marked current", () => {
    const out = fromModelOutput(answer([entry("seats", "10", "10 seats"), entry("seats", "12", "12 seats")]));
    expect(out.fields.seats.value).toBeNull();
    expect(out.fields.seats.alternatives.map((a) => a.value)).toEqual([10, 12]);
  });

  it("does not promote a single entry the model did not mark as current", () => {
    const out = fromModelOutput(answer([entry("current_plan", "Pro", "pro", { current: false })]));
    expect(out.fields.current_plan.value).toBeNull();
    expect(out.fields.current_plan.alternatives).toEqual([{ value: "Pro", source_quote: "pro" }]);
  });

  it("ignores a missing reason for a field that has a value", () => {
    const out = fromModelOutput(
      answer([entry("customer_name", "Sophie Delvane", "Sophie Delvane")], [{ field: "customer_name", reason: "not mentioned" }]),
    );
    expect(out.fields.customer_name.missing_reason).toBeNull();
  });

  it("joins several reasons for the same field", () => {
    const out = fromModelOutput(
      answer([], [
        { field: "deadline", reason: "not mentioned" },
        { field: "deadline", reason: "'soon' is not a date" },
      ]),
    );
    expect(out.fields.deadline.missing_reason).toBe("not mentioned; 'soon' is not a date");
  });

  it("maps every account ID entry to a value, with the reason only when there are none", () => {
    const out = fromModelOutput(answer([entry("account_ids", "ACC-73018", "ACC-73018"), entry("account_ids", "ACC-11111", "ACC-11111")]));
    expect(out.fields.account_ids).toEqual({
      values: [
        { value: "ACC-73018", source_quote: "ACC-73018" },
        { value: "ACC-11111", source_quote: "ACC-11111" },
      ],
      missing_reason: null,
    });
    expect(fromModelOutput(answer([], [{ field: "account_ids", reason: "not mentioned" }])).fields.account_ids).toEqual({
      values: [],
      missing_reason: "not mentioned",
    });
  });

  it("converts amounts to a number with the currency, and counts to a number", () => {
    const out = fromModelOutput(
      answer([entry("refund_amount", "1234.5", "1.234,50 €", { currency: "EUR" }), entry("team_size", "25", "a team of 25")]),
    );
    expect(out.fields.refund_amount.value).toEqual({ amount: 1234.5, currency: "EUR" });
    expect(out.fields.team_size.value).toBe(25);
  });

  it("keeps a missing currency null: it is never inferred", () => {
    expect(fromModelOutput(answer([entry("amount", "89", "89")])).fields.amount.value).toEqual({ amount: 89, currency: null });
  });

  it("drops an amount that is not a plain number, saying why, instead of guessing it", () => {
    const out = fromModelOutput(answer([entry("amount", "about 90", "about 90 euros", { currency: "EUR" })]));
    expect(out.fields.amount.value).toBeNull();
    expect(out.fields.amount.alternatives).toEqual([]);
    expect(out.fields.amount.missing_reason).toBe('the model returned "about 90", which is not a plain number');
  });

  it("keeps the value as text for text fields, and ignores a currency set on them", () => {
    const out = fromModelOutput(answer([entry("iban", "IT60 X054 2811 1010 0000 0123 456", "IT60 X054 2811 1010 0000 0123 456", { currency: "EUR" })]));
    expect(out.fields.iban.value).toBe("IT60 X054 2811 1010 0000 0123 456");
  });

  it("passes intent and summary through", () => {
    const out = fromModelOutput(answer());
    expect(out.intent.primary).toBe("refund_request");
    expect(out.summary).toBe("Refund for a duplicate charge.");
  });
});
