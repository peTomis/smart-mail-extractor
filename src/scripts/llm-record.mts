/**
 * Records the model's answers to the sample emails, for Replay mode.
 *
 * Every email goes through the same ingestion, prompt and API call as LLM mode;
 * the raw answer is saved in data/llm-recordings/<fingerprint>.json. Emails that
 * already have a recording for the current fingerprint are skipped, so the
 * script can be stopped and resumed without paying twice.
 *
 * Usage (requires ANTHROPIC_API_KEY, read from the environment or .env.local):
 *   npm run llm:record                       # every email not recorded yet
 *   npm run llm:record -- --limit 5          # only the first 5 to record
 *   npm run llm:record -- --only gen-003,gen-152
 *   npm run llm:record -- --force            # record again even if a recording exists
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { loadConfig } from "@/config/env";
import { createAnthropicProvider } from "@/infrastructure/llm/anthropic.provider";
import { fingerprint } from "@/infrastructure/llm/fingerprint";
import { createRecordingProvider } from "@/infrastructure/llm/replay.provider";
import type { LlmProvider } from "@/infrastructure/llm/types";
import { DATASET_PATH } from "@/modules/email/email.repository";
import { EmailListSchema } from "@/modules/email/email.schema";
import { ingest } from "@/modules/email/ingest";
import { buildRequest, extract } from "@/modules/extraction/extract";

/** List prices in USD per million tokens (input, output), for the cost estimate only. */
const PRICES: Record<string, [number, number]> = {
  "claude-sonnet-5-5": [2, 10],
  "claude-opus-5-5": [4, 20],
  "claude-haiku-5-5": [0.1, 0.5],
};
const CONCURRENCY = 4;

const { values: args } = parseArgs({
  options: {
    only: { type: "string" },
    limit: { type: "string" },
    force: { type: "boolean", default: false },
  },
});

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const config = loadConfig();
if (!config.apiKey) {
  console.error("ANTHROPIC_API_KEY is not set (environment or .env.local). Recording needs a real API key.");
  process.exit(1);
}

// Count the tokens of every live call, for the final report.
const usage = { input: 0, output: 0, calls: 0 };
const live = createAnthropicProvider(config.apiKey);
const counting: LlmProvider = {
  name: live.name,
  async complete(request, meta) {
    const response = await live.complete(request, meta);
    usage.calls++;
    usage.input += response.usage?.inputTokens ?? 0;
    usage.output += response.usage?.outputTokens ?? 0;
    return response;
  },
};
const provider = createRecordingProvider(counting, config.recordingsDir);

const only = args.only ? new Set(args.only.split(",").map((s) => s.trim())) : null;
const emails = EmailListSchema.parse(JSON.parse(readFileSync(DATASET_PATH, "utf8")))
  .filter((e) => !only || only.has(e.id))
  .map(ingest);

const isRecorded = (e: (typeof emails)[number]) =>
  existsSync(join(config.recordingsDir, `${fingerprint(buildRequest(e, config.model))}.json`));
const recorded = emails.filter(isRecorded).length;
let todo = args.force ? emails : emails.filter((e) => !isRecorded(e));
if (args.limit) todo = todo.slice(0, Number(args.limit));

console.log(`Model ${config.model}. ${emails.length} emails selected, ${recorded} already recorded, ${todo.length} to record now.`);

// Answers the model gave but that are unusable (refusal, cut off, invalid JSON or schema)
// are recorded and replay as failed records. A failed call (API error) has no answer,
// so nothing is recorded; such errors (credit, key, quota) usually hit every call,
// so no new email is started after the first one.
const unusable: string[] = [];
const callErrors: string[] = [];
let done = 0;
async function worker(queue: typeof todo) {
  for (let item = queue.shift(); item; item = queue.shift()) {
    const attempt = await extract(item, provider, config.model);
    done++;
    const callFailed = attempt.error !== null && attempt.stopReason === null;
    if (callFailed) {
      callErrors.push(`${item.email.id}: ${attempt.error}`);
      queue.length = 0;
    } else if (attempt.error) {
      unusable.push(`${item.email.id}: ${attempt.error}`);
    }
    console.log(`[${done}/${todo.length}] ${item.email.id} ${attempt.error ? `FAILED – ${attempt.error}` : `ok (${attempt.output?.intent.primary})`}`);
  }
}
const queue = [...todo];
await Promise.all(Array.from({ length: CONCURRENCY }, () => worker(queue)));

const price = PRICES[config.model];
const cost = price ? (usage.input * price[0] + usage.output * price[1]) / 1e6 : null;
console.log(
  `\nDone: ${usage.calls} calls, ${usage.input} input and ${usage.output} output tokens` +
    (cost === null ? "." : `, about $${cost.toFixed(2)} at list prices.`),
);
if (unusable.length > 0) {
  console.log(`${unusable.length} answers are unusable (recorded anyway, they will show as failed records):`);
  for (const f of unusable) console.log(`  ${f}`);
}
if (callErrors.length > 0) {
  console.log(`${callErrors.length} calls failed and were not recorded; recording stopped. Fix the cause and run again:`);
  for (const f of callErrors) console.log(`  ${f}`);
  process.exitCode = 1;
}
