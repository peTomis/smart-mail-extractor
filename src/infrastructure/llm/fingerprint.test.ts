import { describe, expect, it } from "vitest";
import { fingerprint } from "./fingerprint";
import type { LlmRequest } from "./types";

const request: LlmRequest = {
  model: "claude-sonnet-5-5",
  system: "system prompt",
  userMessage: "email",
  outputSchema: { type: "object", properties: { a: { type: "string" } } },
  maxTokens: 16000,
};

describe("fingerprint", () => {
  it("is stable for the same request", () => {
    expect(fingerprint(request)).toBe(fingerprint({ ...request }));
    expect(fingerprint(request)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("does not depend on key order", () => {
    const reordered = { maxTokens: 16000, outputSchema: { properties: { a: { type: "string" } }, type: "object" }, userMessage: "email", system: "system prompt", model: "claude-sonnet-5-5" };
    expect(fingerprint(reordered as LlmRequest)).toBe(fingerprint(request));
  });

  it.each([
    ["model", { model: "claude-haiku-5-5" }],
    ["prompt", { system: "system prompt v2" }],
    ["email", { userMessage: "another email" }],
    ["schema", { outputSchema: { type: "object" } }],
    ["token limit", { maxTokens: 8000 }],
  ])("changes when the %s changes", (_label, change) => {
    expect(fingerprint({ ...request, ...change })).not.toBe(fingerprint(request));
  });
});
