import { z } from "zod";
import {
  COMMON_FIELDS,
  FIELD_KINDS,
  FIELDS_BY_INTENT,
  FieldNameSchema,
  IntentSchema,
  type ExtractionOutput,
  type FieldName,
  type Intent,
} from "@/modules/extraction/extraction.schema";
import type { ValidationResult } from "@/modules/validation/validate-extraction";

/*
 * Measures extractions against hand-labelled expectations (data/expected). Pure: it
 * compares data, so it runs on recorded answers without any API call.
 *
 * For every scored field the outcome is one of:
 * - correct: the expected value; correct_absent: expected null and got null;
 * - wrong: a value, but not the expected one;
 * - invented: a value where the email gives none (the error the system exists to avoid);
 * - missed: null where the email gives a value.
 * For wrong and invented values it also records whether validation flagged the field,
 * because an error the operator is warned about is much less harmful than one that
 * looks fine.
 */

// ---------------------------------------------------------------- expected set

const ExpectedEmailSchema = z.object({
  id: z.string(),
  intent: z.object({ primary: IntentSchema, acceptable: z.array(IntentSchema).optional(), secondary: z.array(IntentSchema) }),
  fields: z.partialRecord(FieldNameSchema, z.unknown()),
  ignore: z.array(FieldNameSchema).optional(),
  notes: z.string().optional(),
});
export const ExpectedSetSchema = z.object({ emails: z.array(ExpectedEmailSchema) });
export type ExpectedEmail = z.infer<typeof ExpectedEmailSchema>;

// ---------------------------------------------------------------- comparison

export type Outcome = "correct" | "correct_absent" | "wrong" | "invented" | "missed";

const compact = (v: unknown) => String(v).toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const isEmpty = (v: unknown) => v === null || v === undefined || (Array.isArray(v) && v.length === 0);

/** Whether an extracted value matches the expected one, by kind of field. */
export function sameValue(name: FieldName, expected: unknown, actual: unknown): boolean {
  switch (FIELD_KINDS[name]) {
    case "list": {
      const a = new Set((actual as string[]).map(compact));
      const e = new Set((expected as string[]).map(compact));
      return a.size === e.size && [...e].every((v) => a.has(v));
    }
    case "amount": {
      const a = actual as { amount: number; currency: string | null };
      const e = expected as { amount: number; currency: string | null };
      return Math.abs(a.amount - e.amount) < 0.005 && (a.currency ?? null) === (e.currency ?? null);
    }
    case "count":
    case "date":
      return actual === expected;
    default: {
      // Names may be given in full or in part ("Sophie" for "Sophie Delvane").
      const [a, e] = [compact(actual), compact(expected)];
      if (a === e) return true;
      return (name === "customer_name" || name === "company_name") && a !== "" && e !== "" && (a.includes(e) || e.includes(a));
    }
  }
}

export function compareField(name: FieldName, expected: unknown, actual: unknown): Outcome {
  if (isEmpty(expected)) return isEmpty(actual) ? "correct_absent" : "invented";
  if (isEmpty(actual)) return "missed";
  return sameValue(name, expected, actual) ? "correct" : "wrong";
}

/** The value of a field as the extraction gives it (account IDs as a list). */
export function extractedValue(output: ExtractionOutput, name: FieldName): unknown {
  if (name === "account_ids") {
    const ids = output.fields.account_ids.values.map((v) => v.value);
    return ids.length > 0 ? ids : null;
  }
  return output.fields[name].value;
}

/** Fields scored for an email: those labelled, plus every field relevant to its expected intent, minus ignored ones. */
export function scoredFields(expected: ExpectedEmail): FieldName[] {
  const names = new Set<FieldName>([...COMMON_FIELDS, ...FIELDS_BY_INTENT[expected.intent.primary], ...(Object.keys(expected.fields) as FieldName[])]);
  for (const n of expected.ignore ?? []) names.delete(n);
  return [...names];
}

// ---------------------------------------------------------------- evaluation of one email

export type FieldScore = {
  field: FieldName;
  outcome: Outcome;
  expected: unknown;
  actual: unknown;
  /** Validation drew attention to the field (not valid, or with issues). */
  flagged: boolean;
};

export type EmailScore = {
  id: string;
  /** null when the extraction failed (no output). */
  intent: { expected: Intent; acceptable: Intent[]; actual: Intent | null; correct: boolean; ambiguous: boolean };
  fields: FieldScore[];
  failed: boolean;
};

export function evaluateEmail(expected: ExpectedEmail, output: ExtractionOutput | null, validation: ValidationResult | null): EmailScore {
  const acceptable = expected.intent.acceptable ?? [expected.intent.primary];
  const actualIntent = output?.intent.primary ?? null;
  const intent = {
    expected: expected.intent.primary,
    acceptable,
    actual: actualIntent,
    correct: actualIntent !== null && acceptable.includes(actualIntent),
    ambiguous: acceptable.length > 1,
  };
  if (!output || !validation) return { id: expected.id, intent, fields: [], failed: true };

  const fields = scoredFields(expected).map((field): FieldScore => {
    const want = expected.fields[field] ?? null;
    const got = extractedValue(output, field);
    const { status, issues } = validation.fields[field];
    return { field, outcome: compareField(field, want, got), expected: want, actual: got, flagged: status !== "valid" || issues.length > 0 };
  });
  return { id: expected.id, intent, fields, failed: false };
}

// ---------------------------------------------------------------- summary

export type Summary = {
  emails: number;
  failed: number;
  intent: { correct: number; total: number; clearCorrect: number; clearTotal: number };
  fields: Record<Outcome, number> & { total: number };
  /** Wrong and invented values, and how many of them validation flagged. */
  errors: { wrong: number; wrongFlagged: number; invented: number; inventedFlagged: number };
};

export function summarize(scores: readonly EmailScore[]): Summary {
  const all = scores.flatMap((s) => s.fields);
  const count = (o: Outcome) => all.filter((f) => f.outcome === o).length;
  const clear = scores.filter((s) => !s.intent.ambiguous);
  return {
    emails: scores.length,
    failed: scores.filter((s) => s.failed).length,
    intent: {
      correct: scores.filter((s) => s.intent.correct).length,
      total: scores.length,
      clearCorrect: clear.filter((s) => s.intent.correct).length,
      clearTotal: clear.length,
    },
    fields: {
      correct: count("correct"),
      correct_absent: count("correct_absent"),
      wrong: count("wrong"),
      invented: count("invented"),
      missed: count("missed"),
      total: all.length,
    },
    errors: {
      wrong: count("wrong"),
      wrongFlagged: all.filter((f) => f.outcome === "wrong" && f.flagged).length,
      invented: count("invented"),
      inventedFlagged: all.filter((f) => f.outcome === "invented" && f.flagged).length,
    },
  };
}
