import {
  ExtractionOutputSchema,
  IntentSchema,
  type ExtractionOutput,
  type FieldName,
} from "@/modules/extraction/extraction.schema";
import {
  recordStatus,
  validateExtraction,
  type RecordStatus as ValidationStatus,
  type ValidationContext,
  type ValidationResult,
} from "@/modules/validation/validate-extraction";
import { z } from "zod";

/*
 * A record is what the operator works on: the latest extraction of an email with
 * the operator's corrections applied on top. It is computed, never stored, so the
 * model's original answer and every correction remain available.
 */

/** `failed`: the extraction produced no usable output (API error, refusal, invalid JSON). */
export type RecordStatus = ValidationStatus | "failed";

export type StoredExtraction = {
  id: number;
  emailId: string;
  createdAt: string;
  provider: string;
  model: string;
  fingerprint: string;
  stopReason: string | null;
  rawOutput: string | null;
  output: ExtractionOutput | null;
  error: string | null;
};

export const CORRECTION_TARGETS = [
  "intent.primary",
  "intent.secondary",
  ...(Object.keys(ExtractionOutputSchema.shape.fields.shape) as FieldName[]),
] as const;
export type CorrectionTarget = (typeof CORRECTION_TARGETS)[number];

/** "set" replaces the model's value; "revert" goes back to it, undoing earlier changes. */
export type CorrectionKind = "set" | "revert";

export type Correction = {
  id: number;
  extractionId: number;
  createdAt: string;
  kind: CorrectionKind;
  target: CorrectionTarget;
  /** The operator's value; null means "this value is not in the email". */
  value: unknown;
  note: string | null;
};

export type Origin = "model" | "operator";

export type BuiltRecord = {
  extraction: StoredExtraction;
  /** Output with corrections applied; null when the extraction failed. */
  output: ExtractionOutput | null;
  /** Who set each corrected target. Targets not listed come from the model. */
  origins: Partial<Record<CorrectionTarget, Origin>>;
  validation: ValidationResult | null;
  status: RecordStatus;
};

/** Checks that a correction value has the right shape for its target. */
export function correctionValueSchema(target: CorrectionTarget): z.ZodType {
  if (target === "intent.primary") return IntentSchema;
  if (target === "intent.secondary") return z.array(IntentSchema);
  if (target === "account_ids") return z.array(z.string()).nullable();
  return ExtractionOutputSchema.shape.fields.shape[target].shape.value;
}

/**
 * Applies corrections in order: for each target, the latest correction wins. A
 * revert puts the model's value back, so the target counts as the model's again.
 */
export function applyCorrections(output: ExtractionOutput, corrections: readonly Correction[]) {
  const result: ExtractionOutput = structuredClone(output);
  const origins: Partial<Record<CorrectionTarget, Origin>> = {};

  for (const c of corrections) {
    if (c.kind === "revert") {
      delete origins[c.target];
      if (c.target === "intent.primary") result.intent.primary = output.intent.primary;
      else if (c.target === "intent.secondary") result.intent.secondary = [...output.intent.secondary];
      else (result.fields[c.target] as unknown) = structuredClone(output.fields[c.target]);
      continue;
    }
    origins[c.target] = "operator";
    if (c.target === "intent.primary") result.intent.primary = c.value as ExtractionOutput["intent"]["primary"];
    else if (c.target === "intent.secondary") result.intent.secondary = c.value as ExtractionOutput["intent"]["secondary"];
    else if (c.target === "account_ids") {
      const ids = (c.value as string[] | null) ?? [];
      result.fields.account_ids = {
        values: ids.map((value) => ({ value, source_quote: "" })),
        missing_reason: ids.length === 0 ? "removed by the operator" : null,
      };
    } else {
      // An operator value replaces the model's, including its conflicting alternatives.
      (result.fields[c.target] as unknown) = {
        value: c.value,
        source_quote: null,
        missing_reason: c.value === null ? "removed by the operator" : null,
        alternatives: [],
      };
    }
  }
  return { output: result, origins };
}

/** Evidence warnings make sense for model values only: an operator value has no quote by design. */
const MODEL_ONLY_ISSUES = new Set(["quote_missing", "missing_without_reason"]);

export function buildRecord(
  extraction: StoredExtraction,
  corrections: readonly Correction[],
  ctx: ValidationContext,
): BuiltRecord {
  if (extraction.output === null) {
    return { extraction, output: null, origins: {}, validation: null, status: "failed" };
  }
  const { output, origins } = applyCorrections(extraction.output, corrections);
  const validation = validateExtraction(output, ctx);

  for (const [name, field] of Object.entries(validation.fields) as [FieldName, ValidationResult["fields"][FieldName]][]) {
    if (origins[name] === "operator") field.issues = field.issues.filter((i) => !MODEL_ONLY_ISSUES.has(i.code));
  }
  // Recompute the record status after dropping those warnings.
  validation.status = recordStatus(validation.fields, validation.issues, validation.unmetRequirements);

  return { extraction, output, origins, validation, status: validation.status };
}
