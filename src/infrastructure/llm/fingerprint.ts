import { createHash } from "node:crypto";
import type { LlmRequest } from "./types";

/** JSON with object keys sorted, so that key order never changes the hash. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

/**
 * Identifies a request by everything that determines its answer: model, prompt,
 * output schema, email content, token limit. Replay mode looks recordings up by
 * this hash, so a change to the prompt or schema makes old recordings unreachable
 * instead of silently reusing answers to a request that no longer exists.
 */
export function fingerprint(request: LlmRequest): string {
  return createHash("sha256").update(canonical(request)).digest("hex");
}
