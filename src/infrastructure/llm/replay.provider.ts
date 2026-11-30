import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { fingerprint } from "./fingerprint";
import { LlmError, type LlmProvider, type LlmRequest, type LlmResponse } from "./types";

/*
 * Record & Replay.
 *
 * A recording is the raw answer to one request, stored in
 * <dir>/<fingerprint>.json. `createRecordingProvider` wraps a live provider and
 * writes recordings; `createReplayProvider` reads them back, so the rest of the
 * app runs unchanged without an API key and with the same result every time.
 */

const RecordingSchema = z.object({
  fingerprint: z.string(),
  /** Human-readable hint of what was recorded (e.g. the email id). Not part of the fingerprint. */
  label: z.string().nullable(),
  recordedAt: z.string(),
  response: z.object({
    text: z.string().nullable(),
    stopReason: z.string().nullable(),
    model: z.string(),
    usage: z
      .object({ inputTokens: z.number(), outputTokens: z.number(), cacheReadTokens: z.number(), cacheWriteTokens: z.number() })
      .nullable(),
  }),
});
export type Recording = z.infer<typeof RecordingSchema>;

const fileFor = (dir: string, key: string) => join(dir, `${key}.json`);

export function createReplayProvider(dir: string): LlmProvider {
  return {
    name: "replay",
    async complete(request: LlmRequest, meta?: { label?: string }): Promise<LlmResponse> {
      const key = fingerprint(request);
      const file = fileFor(dir, key);
      if (!existsSync(file)) {
        const what = meta?.label ? ` for ${meta.label}` : "";
        throw new LlmError(
          "missing_recording",
          `No recorded answer${what} matches this request (fingerprint ${key.slice(0, 12)}…). ` +
            "Either the email is not part of the recorded sample, or the prompt or schema changed since the recording: " +
            "run `npm run llm:record` with an API key, or use LLM mode.",
        );
      }
      return RecordingSchema.parse(JSON.parse(readFileSync(file, "utf8"))).response;
    },
  };
}

export function createRecordingProvider(inner: LlmProvider, dir: string, now: () => Date = () => new Date()): LlmProvider {
  return {
    name: inner.name,
    async complete(request: LlmRequest, meta?: { label?: string }): Promise<LlmResponse> {
      const response = await inner.complete(request, meta);
      const recording: Recording = {
        fingerprint: fingerprint(request),
        label: meta?.label ?? null,
        recordedAt: now().toISOString(),
        response,
      };
      mkdirSync(dir, { recursive: true });
      writeFileSync(fileFor(dir, recording.fingerprint), JSON.stringify(recording, null, 2) + "\n");
      return response;
    },
  };
}
