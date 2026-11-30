import { describe, expect, it } from "vitest";
import { fingerprint } from "@/infrastructure/llm/fingerprint";
import { LlmError, type LlmProvider, type LlmResponse } from "@/infrastructure/llm/types";
import { ingest } from "@/modules/email/ingest";
import { buildRequest, extract } from "./extract";
import { ExtractionOutputSchema, type ExtractionOutput } from "./extraction.schema";

const email = ingest({
  id: "gen-002",
  subject: "Can't log in",
  from_name: "Martin Kelvren",
  from_email: "martin.kelvren@example.org",
  sent_at: "2026-03-14T09:12:00+01:00",
  format: "text",
  body: "Password reset doesn't work. Tried twice. Can someone help?",
});

const missing = { value: null, source_quote: null, missing_reason: "not mentioned", alternatives: [] };
const validOutput: ExtractionOutput = {
  intent: { primary: "account_access", secondary: [], rationale: "Cannot log in." },
  summary: "Password reset does not work.",
  fields: {
    ...(Object.fromEntries(Object.keys(ExtractionOutputSchema.shape.fields.shape).map((n) => [n, missing])) as unknown as ExtractionOutput["fields"]),
    account_ids: { values: [], missing_reason: "not mentioned" },
  },
};

const respond = (response: Partial<LlmResponse>): LlmProvider => ({
  name: "replay",
  complete: async () => ({ text: null, stopReason: "end_turn", model: "claude-sonnet-5-5", usage: null, ...response }),
});

describe("extract", () => {
  it("returns the parsed output for a valid answer", async () => {
    const attempt = await extract(email, respond({ text: JSON.stringify(validOutput) }), "claude-sonnet-5-5");
    expect(attempt).toMatchObject({ provider: "replay", output: validOutput, error: null, stopReason: "end_turn" });
    expect(attempt.fingerprint).toBe(fingerprint(buildRequest(email, "claude-sonnet-5-5")));
  });

  it("keeps the raw answer even when it cannot be used", async () => {
    const attempt = await extract(email, respond({ text: "not json" }), "claude-sonnet-5-5");
    expect(attempt).toMatchObject({ rawOutput: "not json", output: null, error: "The answer is not valid JSON." });
  });

  it("rejects an answer that does not match the schema, saying where", async () => {
    const wrong = { ...validOutput, intent: { ...validOutput.intent, primary: "complaint" } };
    const attempt = await extract(email, respond({ text: JSON.stringify(wrong) }), "claude-sonnet-5-5");
    expect(attempt.output).toBeNull();
    expect(attempt.error).toMatch(/does not match the expected schema \(intent\.primary/);
  });

  it("turns a refusal into an error instead of parsing", async () => {
    const attempt = await extract(email, respond({ stopReason: "refusal" }), "claude-sonnet-5-5");
    expect(attempt).toMatchObject({ output: null, error: "The model declined to process this email." });
  });

  it("does not use a truncated answer", async () => {
    const attempt = await extract(email, respond({ text: '{"intent":', stopReason: "max_tokens" }), "claude-sonnet-5-5");
    expect(attempt.output).toBeNull();
    expect(attempt.error).toMatch(/cut off/);
  });

  it("records the model that actually answered", async () => {
    const attempt = await extract(email, respond({ text: JSON.stringify(validOutput), model: "claude-sonnet-5" }), "claude-sonnet-5-5");
    expect(attempt.model).toBe("claude-sonnet-5");
  });

  it("returns provider failures (API error, missing recording) as attempts, not exceptions", async () => {
    const failing: LlmProvider = {
      name: "replay",
      complete: async () => {
        throw new LlmError("missing_recording", "No recorded answer for gen-002.");
      },
    };
    const attempt = await extract(email, failing, "claude-sonnet-5-5");
    expect(attempt).toMatchObject({ output: null, rawOutput: null, error: "No recorded answer for gen-002." });
  });

  it("passes the email id to the provider, so missing recordings can name it", async () => {
    let label: string | undefined;
    const spy: LlmProvider = { name: "replay", complete: async (_r, meta) => ((label = meta?.label), { text: JSON.stringify(validOutput), stopReason: "end_turn", model: "m", usage: null }) };
    await extract(email, spy, "claude-sonnet-5-5");
    expect(label).toBe("gen-002");
  });
});
