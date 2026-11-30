import { FIELD_KINDS, INTENTS, type FieldName, type Intent } from "@/modules/extraction/extraction.schema";
import { parseNumber } from "@/modules/validation/amounts";
import { CORRECTION_TARGETS, type CorrectionTarget } from "./record";

/*
 * Turns what the operator typed into a correction value. Pure, so it is testable
 * without a browser; the UI and its Server Action only pass strings through.
 *
 * Input is untrusted: a Server Action can be called by anyone who can send a POST,
 * so every value is checked here, and its shape again by addCorrection.
 * Formats (a valid IBAN, a plausible date) are NOT checked here: a corrected value
 * goes through the same validation as a model value and is flagged the same way.
 */

export type CorrectionInput = {
  /** "Not in the email": the value is removed (null). */
  clear?: boolean;
  value?: string;
  /** Amount fields only. */
  currency?: string;
  /** intent.secondary only: the selected intents. */
  values?: string[];
};

export type ParsedCorrection = { ok: true; value: unknown } | { ok: false; error: string };

export function isCorrectionTarget(target: string): target is CorrectionTarget {
  return (CORRECTION_TARGETS as readonly string[]).includes(target);
}

const isIntent = (v: string): v is Intent => (INTENTS as readonly string[]).includes(v);

export function parseCorrection(target: CorrectionTarget, input: CorrectionInput): ParsedCorrection {
  if (target === "intent.primary") {
    const v = input.value?.trim() ?? "";
    return isIntent(v) ? { ok: true, value: v } : { ok: false, error: "Choose an intent from the list." };
  }
  if (target === "intent.secondary") {
    const values = (input.values ?? []).map((v) => v.trim()).filter((v) => v !== "");
    const unknown = values.filter((v) => !isIntent(v));
    if (unknown.length > 0) return { ok: false, error: `Unknown intent: ${unknown.join(", ")}.` };
    return { ok: true, value: [...new Set(values)] };
  }

  if (input.clear) return { ok: true, value: null };
  const raw = input.value?.trim() ?? "";
  if (raw === "") return { ok: false, error: 'Enter a value, or use "Not in the email".' };
  return parseFieldValue(target, raw, input.currency);
}

function parseFieldValue(field: FieldName, raw: string, currency: string | undefined): ParsedCorrection {
  switch (FIELD_KINDS[field]) {
    case "list": {
      const ids = raw.split(/[\s,;]+/).filter((v) => v !== "");
      return { ok: true, value: [...new Set(ids)] };
    }
    case "amount": {
      // Only a currency symbol may come with the number ("€89.00"); anything else is not an amount.
      const number = raw.replace(/[€£$]/g, "").trim();
      const amount = /^-?\d[\d.,\s]*$/.test(number) ? parseNumber(number) : null;
      if (amount === null) return { ok: false, error: `"${raw}" is not an amount.` };
      const code = currency?.trim().toUpperCase() ?? "";
      return { ok: true, value: { amount, currency: code === "" ? null : code } };
    }
    case "count": {
      if (!/^\d+$/.test(raw)) return { ok: false, error: `"${raw}" is not a whole number.` };
      return { ok: true, value: Number(raw) };
    }
    default:
      return { ok: true, value: raw };
  }
}
