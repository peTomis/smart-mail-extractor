import { z } from "zod";

/*
 * Configuration read from environment variables, validated once.
 *
 * A missing or malformed variable fails with a clear message here, instead of
 * failing later deep in the code. Variables are documented in .env.example and
 * in the README ("Setup and run").
 */

/** Empty values in .env files ("EXTRACTOR_MODE=") mean "not set". */
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), schema.optional());

const EnvSchema = z.object({
  ANTHROPIC_API_KEY: optional(z.string().trim()),
  ANTHROPIC_MODEL: optional(z.string().trim()),
  EXTRACTOR_MODE: optional(z.enum(["llm", "replay"])),
});

export type RunMode = "llm" | "replay";

export type AppConfig = {
  mode: RunMode;
  model: string;
  apiKey: string | null;
  /** Where Replay mode reads, and recording writes, saved LLM responses. */
  recordingsDir: string;
};

export const DEFAULT_MODEL = "claude-sonnet-5-5";
export const RECORDINGS_DIR = "data/llm-recordings";

export function loadConfig(env: Record<string, string | undefined> = process.env): AppConfig {
  const parsed = EnvSchema.safeParse(env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid configuration (${problems}). See .env.example.`);
  }
  const { ANTHROPIC_API_KEY: apiKey, ANTHROPIC_MODEL: model, EXTRACTOR_MODE: forced } = parsed.data;

  // Replay mode unless a key is available, or a mode is forced.
  const mode: RunMode = forced ?? (apiKey ? "llm" : "replay");
  if (mode === "llm" && !apiKey) {
    throw new Error("EXTRACTOR_MODE=llm requires ANTHROPIC_API_KEY. Set the key, or leave EXTRACTOR_MODE empty to use Replay mode.");
  }

  return { mode, model: model ?? DEFAULT_MODEL, apiKey: apiKey ?? null, recordingsDir: RECORDINGS_DIR };
}
