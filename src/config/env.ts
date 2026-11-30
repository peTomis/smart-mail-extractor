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
  ANTHROPIC_CACHE_TTL: optional(z.enum(["5m", "1h"])),
  DATABASE_PATH: optional(z.string().trim()),
  /** Set by Vercel on its servers ("1"). */
  VERCEL: optional(z.string()),
});

export type RunMode = "llm" | "replay";

/**
 * How long the API keeps the cached system prompt. "5m" (default) suits calls in
 * quick succession, like a recording run; "1h" suits steady but sparse traffic
 * (e.g. an email every few minutes), where a 5-minute cache would keep expiring.
 * See README ("Prompt caching").
 */
export type CacheTtl = "5m" | "1h";

export type AppConfig = {
  mode: RunMode;
  model: string;
  apiKey: string | null;
  cacheTtl: CacheTtl;
  /** Where Replay mode reads, and recording writes, saved LLM responses. */
  recordingsDir: string;
  /** SQLite database file used by the app. */
  databasePath: string;
};

export const DEFAULT_MODEL = "claude-sonnet-5-5";
export const RECORDINGS_DIR = "data/llm-recordings";
export const DEFAULT_DATABASE_PATH = "data/app.db";
/**
 * On Vercel the project folder is read-only and only /tmp is writable. The file
 * there belongs to one server instance and is lost when it stops: see README,
 * "Known limitations".
 */
export const VERCEL_DATABASE_PATH = "/tmp/app.db";

export function loadConfig(env: Record<string, string | undefined> = process.env): AppConfig {
  const parsed = EnvSchema.safeParse(env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid configuration (${problems}). See .env.example.`);
  }
  const { ANTHROPIC_API_KEY: apiKey, ANTHROPIC_MODEL: model, EXTRACTOR_MODE: forced, ANTHROPIC_CACHE_TTL: cacheTtl, DATABASE_PATH: databasePath, VERCEL: onVercel } = parsed.data;

  // Replay mode unless a key is available, or a mode is forced.
  const mode: RunMode = forced ?? (apiKey ? "llm" : "replay");
  if (mode === "llm" && !apiKey) {
    throw new Error("EXTRACTOR_MODE=llm requires ANTHROPIC_API_KEY. Set the key, or leave EXTRACTOR_MODE empty to use Replay mode.");
  }

  return {
    mode,
    model: model ?? DEFAULT_MODEL,
    apiKey: apiKey ?? null,
    cacheTtl: cacheTtl ?? "5m",
    recordingsDir: RECORDINGS_DIR,
    databasePath: databasePath ?? (onVercel ? VERCEL_DATABASE_PATH : DEFAULT_DATABASE_PATH),
  };
}
