import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { fingerprint } from "@/infrastructure/llm/fingerprint";
import { LlmError, type LlmProvider, type LlmRequest } from "@/infrastructure/llm/types";
import type { IngestedEmail } from "@/modules/email/ingest";
import { ModelOutputSchema, type ExtractionOutput } from "./extraction.schema";
import { fromModelOutput } from "./from-model-output";
import { SYSTEM_PROMPT, buildUserMessage } from "./prompt";

/*
 * One extraction attempt: build the request, ask the provider, parse the answer.
 *
 * It never throws for an unusable answer. Every outcome — success, API error,
 * missing recording, refusal, truncated or malformed answer — is returned as an
 * attempt, so it can be stored and shown to the operator ("failed" record)
 * instead of disappearing in a log.
 */

/** Generous: the answer is a few hundred tokens, but thinking tokens count too. */
const MAX_TOKENS = 16000;

/** The model answers in ModelOutputSchema (candidate lists); see extraction.schema.ts for why. */
const OUTPUT_SCHEMA = zodOutputFormat(ModelOutputSchema).schema;

export type ExtractionAttempt = {
  provider: LlmProvider["name"];
  /** The model that answered (or was asked, when there is no answer). */
  model: string;
  fingerprint: string;
  stopReason: string | null;
  /** The answer exactly as received, in the model's shape (ModelOutputSchema). */
  rawOutput: string | null;
  /** The answer turned into the extraction shape used by the rest of the app. */
  output: ExtractionOutput | null;
  error: string | null;
};

export function buildRequest(ingested: IngestedEmail, model: string): LlmRequest {
  return {
    model,
    system: SYSTEM_PROMPT,
    userMessage: buildUserMessage(ingested),
    outputSchema: OUTPUT_SCHEMA,
    maxTokens: MAX_TOKENS,
  };
}

export async function extract(ingested: IngestedEmail, provider: LlmProvider, model: string): Promise<ExtractionAttempt> {
  const request = buildRequest(ingested, model);
  const base = { provider: provider.name, model, fingerprint: fingerprint(request), stopReason: null, rawOutput: null, output: null };

  let response;
  try {
    response = await provider.complete(request, { label: ingested.email.id });
  } catch (err) {
    if (err instanceof LlmError) return { ...base, error: err.message };
    throw err;
  }

  const attempt = { ...base, model: response.model, stopReason: response.stopReason, rawOutput: response.text };

  if (response.stopReason === "refusal") {
    return { ...attempt, error: "The model declined to process this email." };
  }
  if (response.stopReason === "max_tokens") {
    return { ...attempt, error: "The answer was cut off by the token limit, so it is incomplete and was not used." };
  }
  if (response.text === null) {
    return { ...attempt, error: "The model returned no answer." };
  }

  let json: unknown;
  try {
    json = JSON.parse(response.text);
  } catch {
    return { ...attempt, error: "The answer is not valid JSON." };
  }
  const parsed = ModelOutputSchema.safeParse(json);
  if (!parsed.success) {
    const issues = parsed.error.issues.slice(0, 3).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    return { ...attempt, error: `The answer does not match the expected schema (${issues}).` };
  }
  return { ...attempt, output: fromModelOutput(parsed.data), error: null };
}
