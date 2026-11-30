import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { describe, expect, it } from "vitest";
import {
  COMMON_FIELDS,
  ExtractionOutputSchema,
  FIELDS_BY_INTENT,
  INTENTS,
  ModelOutputSchema,
  type ExtractionOutput,
  type FieldName,
} from "./extraction.schema";

const emptyField = { value: null, source_quote: null, missing_reason: "not mentioned", alternatives: [] };

function sampleOutput(): ExtractionOutput {
  const fields = Object.fromEntries(
    Object.keys(ExtractionOutputSchema.shape.fields.shape).map((name) => [name, emptyField]),
  ) as unknown as ExtractionOutput["fields"];
  return {
    intent: { primary: "refund_request", secondary: ["cancellation"], rationale: "Asks for money back." },
    summary: "Customer asks a refund for a duplicate February charge.",
    fields: {
      ...fields,
      account_ids: { values: [{ value: "ACC-73018", source_quote: "Account ACC-73018." }], missing_reason: null },
      refund_amount: {
        value: { amount: 89, currency: "EUR" },
        source_quote: "Both transactions were for 89,00 EUR",
        missing_reason: null,
        alternatives: [],
      },
      charge_date: {
        value: "2026-02-26",
        source_quote: "It was definitely the 26th of February",
        missing_reason: null,
        alternatives: [{ value: "2026-02-24", source_quote: "one successful payment on 24/02/2026" }],
      },
    },
  };
}

/** Collects every JSON Schema node, to inspect what is sent to the API. */
function nodes(schema: unknown): Record<string, unknown>[] {
  if (Array.isArray(schema)) return schema.flatMap(nodes);
  if (schema === null || typeof schema !== "object") return [];
  return [schema as Record<string, unknown>, ...Object.values(schema).flatMap(nodes)];
}

describe("ExtractionOutputSchema", () => {
  it("accepts a complete output, including conflicting alternatives", () => {
    expect(ExtractionOutputSchema.safeParse(sampleOutput()).success).toBe(true);
  });

  it("accepts malformed values: format checks belong to validation, not to the schema", () => {
    const output = sampleOutput();
    output.fields.iban = { value: "IT00 not an iban", source_quote: "IT00 not an iban", missing_reason: null, alternatives: [] };
    output.fields.requested_plan = { value: "Enterprise", source_quote: "the Enterprise plan", missing_reason: null, alternatives: [] };
    expect(ExtractionOutputSchema.safeParse(output).success).toBe(true);
  });

  it("rejects an intent outside the closed list", () => {
    const output = sampleOutput() as unknown as { intent: { primary: string } };
    output.intent.primary = "complaint";
    expect(ExtractionOutputSchema.safeParse(output).success).toBe(false);
  });

  it("rejects a missing field: every field must be present, even when null", () => {
    const output = sampleOutput() as unknown as { fields: Record<string, unknown> };
    delete output.fields.iban;
    expect(ExtractionOutputSchema.safeParse(output).success).toBe(false);
  });
});

describe("ModelOutputSchema", () => {
  const base = { intent: sampleOutput().intent, summary: "s", fields: [], missing: [] };

  it("accepts an answer with no values found", () => {
    expect(ModelOutputSchema.safeParse(base).success).toBe(true);
  });

  it("rejects a field name that does not exist", () => {
    const entry = { field: "colour", value: "red", currency: null, source_quote: "red", current: true };
    expect(ModelOutputSchema.safeParse({ ...base, fields: [entry] }).success).toBe(false);
    expect(ModelOutputSchema.safeParse({ ...base, missing: [{ field: "colour", reason: "not mentioned" }] }).success).toBe(false);
  });
});

describe("JSON schema sent to the API", () => {
  const { schema } = zodOutputFormat(ModelOutputSchema);
  const all = nodes(schema);

  // The API rejects large schemas ("compiled grammar is too large"); the limit
  // is not documented. Measured on claude-sonnet-5-5: the domain shape (about
  // 12 KB, 62 union types) and even 10 fields with a typed list each are
  // rejected; the flat list is accepted. These guards catch a schema that grows
  // back towards what was rejected. See extraction.schema.ts.
  it("stays small: one entry shape, few union types", () => {
    const unions = all.filter((n) => Array.isArray(n.anyOf) || Array.isArray(n.type));
    expect(unions.length).toBeLessThanOrEqual(2);
    expect(all.filter((n) => n.type === "object").length).toBeLessThanOrEqual(5);
  });

  it("closes every object with additionalProperties: false", () => {
    const objects = all.filter((n) => n.type === "object");
    expect(objects.length).toBeGreaterThan(0);
    for (const object of objects) expect(object.additionalProperties).toBe(false);
  });

  it("marks every property as required (optional values are nullable instead)", () => {
    for (const object of all.filter((n) => n.type === "object" && n.properties)) {
      expect(new Set(object.required as string[])).toEqual(new Set(Object.keys(object.properties as object)));
    }
  });

  it("uses no constraint that structured outputs do not support", () => {
    const unsupported = ["minLength", "maxLength", "minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum", "multipleOf", "pattern"];
    for (const node of all) for (const key of unsupported) expect(node).not.toHaveProperty(key);
  });
});

describe("fields per intent", () => {
  const schemaFields = Object.keys(ExtractionOutputSchema.shape.fields.shape) as FieldName[];

  it("covers every intent", () => {
    expect(Object.keys(FIELDS_BY_INTENT).sort()).toEqual([...INTENTS].sort());
  });

  it("only references fields that exist in the schema", () => {
    for (const name of [...COMMON_FIELDS, ...Object.values(FIELDS_BY_INTENT).flat()]) {
      expect(schemaFields).toContain(name);
    }
  });

  it("leaves no schema field unused by any intent", () => {
    const used = new Set<FieldName>([...COMMON_FIELDS, ...Object.values(FIELDS_BY_INTENT).flat()]);
    expect(schemaFields.filter((name) => !used.has(name))).toEqual([]);
  });
});
