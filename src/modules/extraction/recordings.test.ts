import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_MODEL, RECORDINGS_DIR } from "@/config/env";
import { fingerprint } from "@/infrastructure/llm/fingerprint";
import { DATASET_PATH } from "@/modules/email/email.repository";
import { EmailListSchema } from "@/modules/email/email.schema";
import { ingest } from "@/modules/email/ingest";
import { buildRequest } from "./extract";

/*
 * Replay mode only works if every sample email has a recording for the CURRENT
 * request (prompt, schema, model). If the prompt changes, this test fails and
 * lists the emails to record again with `npm run llm:record`.
 *
 * Skipped while no recordings exist at all (before the first recording).
 */
const recorded = existsSync(RECORDINGS_DIR) ? readdirSync(RECORDINGS_DIR).filter((f) => f.endsWith(".json")) : [];

describe.skipIf(recorded.length === 0)("recordings for Replay mode", () => {
  it("exist for every sample email with the current prompt, schema and model", () => {
    const emails = EmailListSchema.parse(JSON.parse(readFileSync(DATASET_PATH, "utf8")));
    const missing = emails
      .filter((e) => !existsSync(join(RECORDINGS_DIR, `${fingerprint(buildRequest(ingest(e), DEFAULT_MODEL))}.json`)))
      .map((e) => e.id);
    expect(missing, "emails to record again with `npm run llm:record`").toEqual([]);
  });
});
