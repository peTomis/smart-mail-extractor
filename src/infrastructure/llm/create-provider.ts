import type { AppConfig } from "@/config/env";
import { createAnthropicProvider } from "./anthropic.provider";
import { createReplayProvider } from "./replay.provider";
import type { LlmProvider } from "./types";

/** The only place that decides which provider the app uses. */
export function createProvider(config: AppConfig): LlmProvider {
  if (config.mode === "llm") return createAnthropicProvider(config.apiKey!, config.cacheTtl);
  return createReplayProvider(config.recordingsDir);
}
