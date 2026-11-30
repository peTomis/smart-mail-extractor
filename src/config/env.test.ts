import { describe, expect, it } from "vitest";
import { DEFAULT_MODEL, loadConfig } from "./env";

describe("loadConfig", () => {
  it("uses Replay mode when there is no API key", () => {
    expect(loadConfig({})).toMatchObject({ mode: "replay", apiKey: null, model: DEFAULT_MODEL });
  });

  it("uses LLM mode when an API key is set", () => {
    expect(loadConfig({ ANTHROPIC_API_KEY: "sk-test" })).toMatchObject({ mode: "llm", apiKey: "sk-test" });
  });

  it("treats empty values from .env files as not set", () => {
    expect(loadConfig({ ANTHROPIC_API_KEY: "", EXTRACTOR_MODE: "", ANTHROPIC_MODEL: " " })).toMatchObject({
      mode: "replay",
      model: DEFAULT_MODEL,
    });
  });

  it("lets EXTRACTOR_MODE force Replay mode even with a key", () => {
    expect(loadConfig({ ANTHROPIC_API_KEY: "sk-test", EXTRACTOR_MODE: "replay" }).mode).toBe("replay");
  });

  it("refuses LLM mode without a key, with a clear message", () => {
    expect(() => loadConfig({ EXTRACTOR_MODE: "llm" })).toThrow(/requires ANTHROPIC_API_KEY/);
  });

  it("rejects an unknown mode", () => {
    expect(() => loadConfig({ EXTRACTOR_MODE: "demo" })).toThrow(/Invalid configuration/);
  });

  it("uses the configured model", () => {
    expect(loadConfig({ ANTHROPIC_MODEL: "claude-haiku-5-5" }).model).toBe("claude-haiku-5-5");
  });

  it("caches the system prompt for 5 minutes unless configured otherwise", () => {
    expect(loadConfig({}).cacheTtl).toBe("5m");
    expect(loadConfig({ ANTHROPIC_CACHE_TTL: "" }).cacheTtl).toBe("5m");
    expect(loadConfig({ ANTHROPIC_CACHE_TTL: "1h" }).cacheTtl).toBe("1h");
  });

  it("rejects a cache duration the API does not offer", () => {
    expect(() => loadConfig({ ANTHROPIC_CACHE_TTL: "30m" })).toThrow(/ANTHROPIC_CACHE_TTL/);
  });

  it("stores the database in the project folder, in /tmp on Vercel, or where DATABASE_PATH says", () => {
    expect(loadConfig({}).databasePath).toBe("data/app.db");
    expect(loadConfig({ VERCEL: "1" }).databasePath).toBe("/tmp/app.db");
    expect(loadConfig({ VERCEL: "1", DATABASE_PATH: "/data/x.db" }).databasePath).toBe("/data/x.db");
  });
});
