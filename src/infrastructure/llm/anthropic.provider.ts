import Anthropic from "@anthropic-ai/sdk";
import type { CacheTtl } from "@/config/env";
import { LlmError, type LlmProvider, type LlmRequest, type LlmResponse } from "./types";

/*
 * Live calls to Claude.
 *
 * - Structured outputs (`output_config.format`) constrain the answer to the JSON
 *   schema of the request. They guarantee shape, not truth: the answer is still
 *   validated by the app.
 * - Server-side fallback (`fallbacks: "default"`): if the model declines a
 *   request, the API retries it on a fallback model within the same call. The
 *   model that actually answered is returned in `LlmResponse.model`.
 * - Prompt caching: the system prompt is the same for every email, so it is
 *   marked for caching. Later calls within the cache lifetime (cacheTtl: 5
 *   minutes or 1 hour) read it at a fraction of the input price. The answer does
 *   not change.
 * - No sampling parameters: this model does not accept `temperature`, which is
 *   one reason the answer is not reproducible and Replay mode exists.
 */

const FALLBACK_BETA = "server-side-fallback-2026-07-01";

export function createAnthropicProvider(
  apiKey: string,
  cacheTtl: CacheTtl = "5m",
  client: Anthropic = new Anthropic({ apiKey }),
): LlmProvider {
  return {
    name: "anthropic",
    async complete(request: LlmRequest): Promise<LlmResponse> {
      try {
        const message = await client.beta.messages.create({
          model: request.model,
          max_tokens: request.maxTokens,
          system: [{ type: "text", text: request.system, cache_control: { type: "ephemeral", ttl: cacheTtl } }],
          messages: [{ role: "user", content: request.userMessage }],
          output_config: { format: { type: "json_schema", schema: request.outputSchema } },
          betas: [FALLBACK_BETA],
          fallbacks: "default",
        });
        const text = message.content
          .filter((block) => block.type === "text")
          .map((block) => block.text)
          .join("");
        return {
          text: text === "" ? null : text,
          stopReason: message.stop_reason,
          model: message.model,
          usage: {
            inputTokens: message.usage.input_tokens,
            outputTokens: message.usage.output_tokens,
            cacheReadTokens: message.usage.cache_read_input_tokens ?? 0,
            cacheWriteTokens: message.usage.cache_creation_input_tokens ?? 0,
          },
        };
      } catch (err) {
        if (err instanceof Anthropic.APIError) {
          throw new LlmError("api_error", `Anthropic API error${err.status ? ` ${err.status}` : ""}: ${err.message}`);
        }
        throw err;
      }
    },
  };
}
