import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";
import { createAnthropicProvider } from "./anthropic.provider";
import { LlmError, type LlmRequest } from "./types";

const request: LlmRequest = {
  model: "claude-sonnet-5-5",
  system: "system prompt",
  userMessage: "the email",
  outputSchema: { type: "object", additionalProperties: false },
  maxTokens: 16000,
};

/** A stand-in for the SDK client: no network, records the parameters it received. */
function fakeClient(create: (params: unknown) => Promise<unknown>) {
  const spy = vi.fn(create);
  return { client: { beta: { messages: { create: spy } } } as unknown as Anthropic, create: spy };
}

describe("AnthropicProvider", () => {
  it("sends the request with structured outputs, server-side fallback and a cached system prompt", async () => {
    const { client, create } = fakeClient(async () => ({
      content: [{ type: "text", text: "{}" }],
      stop_reason: "end_turn",
      model: "claude-sonnet-5-5",
      usage: { input_tokens: 1, output_tokens: 1 },
    }));
    await createAnthropicProvider("sk-test", "5m", client).complete(request);

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "claude-sonnet-5-5",
        max_tokens: 16000,
        system: [{ type: "text", text: "system prompt", cache_control: { type: "ephemeral", ttl: "5m" } }],
        messages: [{ role: "user", content: "the email" }],
        output_config: { format: { type: "json_schema", schema: request.outputSchema } },
        fallbacks: "default",
      }),
    );
    expect(create.mock.calls[0][0]).not.toHaveProperty("temperature");
  });

  it("uses the configured cache duration", async () => {
    const { client, create } = fakeClient(async () => ({
      content: [{ type: "text", text: "{}" }],
      stop_reason: "end_turn",
      model: "claude-sonnet-5-5",
      usage: { input_tokens: 1, output_tokens: 1 },
    }));
    await createAnthropicProvider("sk-test", "1h", client).complete(request);
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ system: [{ type: "text", text: "system prompt", cache_control: { type: "ephemeral", ttl: "1h" } }] }));
  });

  it("returns only the text of the answer, skipping thinking blocks, and the model that answered", async () => {
    const { client } = fakeClient(async () => ({
      content: [
        { type: "thinking", thinking: "" },
        { type: "text", text: '{"a":' },
        { type: "text", text: "1}" },
      ],
      stop_reason: "end_turn",
      model: "claude-sonnet-5",
      usage: { input_tokens: 300, output_tokens: 300, cache_read_input_tokens: 4000, cache_creation_input_tokens: 0 },
    }));
    expect(await createAnthropicProvider("sk-test", "5m", client).complete(request)).toEqual({
      text: '{"a":1}',
      stopReason: "end_turn",
      model: "claude-sonnet-5",
      usage: { inputTokens: 300, outputTokens: 300, cacheReadTokens: 4000, cacheWriteTokens: 0 },
    });
  });

  it("returns a refusal as a stop reason, with no text", async () => {
    const { client } = fakeClient(async () => ({
      content: [],
      stop_reason: "refusal",
      model: "claude-sonnet-5-5",
      usage: { input_tokens: 1, output_tokens: 0 },
    }));
    expect(await createAnthropicProvider("sk-test", "5m", client).complete(request)).toMatchObject({ text: null, stopReason: "refusal" });
  });

  it("turns SDK errors into LlmError", async () => {
    const apiError = Object.assign(Object.create(Anthropic.APIError.prototype), { status: 529, message: "Overloaded" });
    const { client } = fakeClient(async () => {
      throw apiError;
    });
    const call = createAnthropicProvider("sk-test", "5m", client).complete(request);
    await expect(call).rejects.toBeInstanceOf(LlmError);
    await expect(call).rejects.toMatchObject({ kind: "api_error", message: expect.stringContaining("529") });
  });
});
