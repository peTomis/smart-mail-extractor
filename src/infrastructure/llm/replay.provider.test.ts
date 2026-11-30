import { mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { fingerprint } from "./fingerprint";
import { createRecordingProvider, createReplayProvider } from "./replay.provider";
import { LlmError, type LlmProvider, type LlmRequest, type LlmResponse } from "./types";

const request: LlmRequest = { model: "m", system: "s", userMessage: "u", outputSchema: {}, maxTokens: 100 };
const answer: LlmResponse = { text: '{"ok":true}', stopReason: "end_turn", model: "m", usage: { inputTokens: 10, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 0 } };

const live: LlmProvider = { name: "anthropic", complete: async () => answer };
const tempDir = () => mkdtempSync(join(tmpdir(), "recordings-"));

describe("Record & Replay", () => {
  it("records an answer under the request fingerprint, then replays it", async () => {
    const dir = tempDir();
    const recorder = createRecordingProvider(live, dir, () => new Date("2026-11-30T10:00:00Z"));
    await recorder.complete(request, { label: "gen-001" });

    expect(readdirSync(dir)).toEqual([`${fingerprint(request)}.json`]);
    const saved = JSON.parse(readFileSync(join(dir, `${fingerprint(request)}.json`), "utf8"));
    expect(saved).toMatchObject({ label: "gen-001", recordedAt: "2026-11-30T10:00:00.000Z", response: answer });

    expect(await createReplayProvider(dir).complete(request)).toEqual(answer);
  });

  it("reports a missing recording when the request changed (e.g. a new prompt)", async () => {
    const dir = tempDir();
    await createRecordingProvider(live, dir).complete(request);
    const changed = { ...request, system: "a different prompt" };

    const replay = createReplayProvider(dir).complete(changed, { label: "gen-001" });
    await expect(replay).rejects.toBeInstanceOf(LlmError);
    await expect(replay).rejects.toMatchObject({ kind: "missing_recording", message: expect.stringContaining("gen-001") });
  });

  it("reports itself as the replay provider, the recorder as the provider it wraps", () => {
    expect(createReplayProvider(tempDir()).name).toBe("replay");
    expect(createRecordingProvider(live, tempDir()).name).toBe("anthropic");
  });
});
