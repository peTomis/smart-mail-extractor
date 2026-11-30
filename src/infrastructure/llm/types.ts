/*
 * The boundary between the app and whatever produces LLM answers.
 *
 * A provider receives a fully built request and returns the model's raw answer.
 * It knows nothing about emails or extraction: the same interface serves the
 * live API (AnthropicProvider) and recorded answers (ReplayProvider).
 */

/** Everything that determines the model's answer. Its hash is the request fingerprint. */
export type LlmRequest = {
  model: string;
  system: string;
  userMessage: string;
  /** JSON schema the answer must follow (structured outputs). */
  outputSchema: Record<string, unknown>;
  maxTokens: number;
};

export type LlmResponse = {
  /** The text of the answer; null when the model produced none. */
  text: string | null;
  /** e.g. "end_turn", "max_tokens", "refusal". */
  stopReason: string | null;
  /** The model that actually answered (may differ from the requested one after a fallback). */
  model: string;
  /**
   * Token counts, for the cost estimate. inputTokens excludes the tokens read from
   * or written to the prompt cache, which are billed at different prices.
   */
  usage: { inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number } | null;
};

export interface LlmProvider {
  readonly name: "anthropic" | "replay";
  complete(request: LlmRequest, meta?: { label?: string }): Promise<LlmResponse>;
}

/** A failure to obtain an answer at all (as opposed to an answer that is unusable). */
export class LlmError extends Error {
  constructor(
    readonly kind: "api_error" | "missing_recording",
    message: string,
  ) {
    super(message);
    this.name = "LlmError";
  }
}
