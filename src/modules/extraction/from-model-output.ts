import type { ExtractionOutput, FieldName, ModelOutput } from "./extraction.schema";

/*
 * Turns the model's answer (one flat list of entries, see ModelOutputSchema) into
 * the extraction shape the rest of the app uses. Pure and deterministic: it moves
 * and converts data, it never adds any.
 *
 * For each field, taking the entries with that field name:
 * - exactly one entry marked current → value, the others → alternatives;
 * - otherwise (no entries, or none / several marked current) → value null,
 *   every entry → alternatives, missing_reason from the `missing` list;
 * - account_ids is a list: every entry is a value.
 *
 * Values arrive as text. Amounts and counts are converted to numbers; an entry
 * that is not a plain number ("about 90") is dropped and the reason says so,
 * because guessing the number would be inventing data.
 *
 * A missing reason is never made up here: if the model gave none, it stays null
 * and validation flags it (missing_without_reason).
 */

type Entry = ModelOutput["fields"][number];
type Candidate<T> = { value: T; source_quote: string; current: boolean };

const PLAIN_NUMBER = /^-?\d+(\.\d+)?$/;

export function fromModelOutput(output: ModelOutput): ExtractionOutput {
  const entriesFor = (name: FieldName) => output.fields.filter((e) => e.field === name);
  const reasonsFor = (name: FieldName) => output.missing.filter((m) => m.field === name).map((m) => m.reason);

  /** Converts each entry with `convert`; entries it cannot convert become reasons. */
  function candidates<T>(name: FieldName, convert: (e: Entry) => T | null) {
    const converted: Candidate<T>[] = [];
    const notConverted: string[] = [];
    for (const e of entriesFor(name)) {
      const value = convert(e);
      if (value === null) notConverted.push(`the model returned "${e.value}", which is not a plain number`);
      else converted.push({ value, source_quote: e.source_quote, current: e.current });
    }
    return { converted, notConverted };
  }

  function toField<T>(name: FieldName, convert: (e: Entry) => T | null) {
    const { converted, notConverted } = candidates(name, convert);
    const current = converted.filter((c) => c.current);
    const chosen = current.length === 1 ? current[0] : null;
    const reasons = [...reasonsFor(name), ...notConverted];
    return {
      value: chosen ? chosen.value : null,
      source_quote: chosen ? chosen.source_quote : null,
      missing_reason: chosen || reasons.length === 0 ? null : reasons.join("; "),
      alternatives: converted.filter((c) => c !== chosen).map((c) => ({ value: c.value, source_quote: c.source_quote })),
    };
  }

  const asText = (e: Entry) => e.value;
  const asNumber = (e: Entry) => (PLAIN_NUMBER.test(e.value.trim()) ? Number(e.value) : null);
  const asAmount = (e: Entry) => {
    const amount = asNumber(e);
    return amount === null ? null : { amount, currency: e.currency };
  };

  const accountIds = entriesFor("account_ids").map((e) => ({ value: e.value, source_quote: e.source_quote }));
  const accountReasons = reasonsFor("account_ids");

  return {
    intent: output.intent,
    summary: output.summary,
    fields: {
      customer_name: toField("customer_name", asText),
      company_name: toField("company_name", asText),
      account_ids: {
        values: accountIds,
        missing_reason: accountIds.length > 0 || accountReasons.length === 0 ? null : accountReasons.join("; "),
      },
      deadline: toField("deadline", asText),
      invoice_number: toField("invoice_number", asText),
      amount: toField("amount", asAmount),
      refund_amount: toField("refund_amount", asAmount),
      charge_date: toField("charge_date", asText),
      vat_number: toField("vat_number", asText),
      iban: toField("iban", asText),
      current_plan: toField("current_plan", asText),
      requested_plan: toField("requested_plan", asText),
      plan_of_interest: toField("plan_of_interest", asText),
      billing_frequency: toField("billing_frequency", asText),
      seats: toField("seats", asNumber),
      team_size: toField("team_size", asNumber),
      effective_date: toField("effective_date", asText),
      update_type: toField("update_type", asText),
      new_value: toField("new_value", asText),
      error_message: toField("error_message", asText),
      occurred_at: toField("occurred_at", asText),
    },
  };
}
