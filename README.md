# Smart Mail Extractor

Analyzes simulated emails and turns them into structured records an operator can
act on: intent classification, field extraction, draft reply and manual review.

> Status: initial scaffold (Next.js). Features are in development.

## Requirements

- Node.js 26 (current LTS, pinned in `.nvmrc` — run `nvm use`). The minimum is
  Node.js 22, required by `better-sqlite3`.
- npm

## Setup and run

```bash
nvm use          # Node.js version from .nvmrc
npm install
npm run dev
```

Open [http://localhost:8924](http://localhost:8924).

No configuration is needed for the demo: without an API key the app runs in
**Replay mode** (see below). To enable **LLM mode**:

```bash
cp .env.example .env.local   # then set ANTHROPIC_API_KEY in .env.local
```

| Variable | Default | Description |
|---|---|---|
| `ANTHROPIC_API_KEY` | _(empty)_ | Anthropic API key. When set, LLM mode is used. |
| `ANTHROPIC_MODEL` | `claude-sonnet-5-5` | Model used in LLM mode. |
| `EXTRACTOR_MODE` | _(automatic)_ | Force `llm` or `replay`. |

`.env.local` is git-ignored, so the key never ends up in the repository.

**Native module.** `better-sqlite3` ships prebuilt binaries for macOS, Linux and
Windows, so nothing is compiled during install. Its `node-gyp` install script is
explicitly denied in `package.json` (`allowScripts`), as are those of
`@parcel/watcher` (Tailwind) and `fsevents` (Vitest watch mode on macOS), which are
also prebuilt.

## Run modes: LLM mode and Replay mode

To guarantee a reproducible demo that works without an API key, the app has two
run modes. They differ in **one step only**: where the model's response comes from.
Everything after it — schema validation, checks against the email text, record
creation, operator review, persistence — is the same code in both modes.

```
LLM mode:     email ──► Claude Sonnet 5.5 (live call) ──┐
                                                        ├──► validation ──► record ──► review ──► DB
Replay mode:  email ──► saved model response (file)  ───┘
```

| | LLM mode | Replay mode |
|---|---|---|
| Requires an API key | Yes | No |
| Sample emails | Live call to the model | Saved response, replayed as is |
| New emails | Live call to the model | Not available (clear message in the UI) |
| Reproducible | No — the model may answer differently each run | Yes — same input, same result, every run |
| Used for | Real use, recording new responses | Demo, automated tests |

**Mode selection.** Replay mode is used automatically when `ANTHROPIC_API_KEY` is
not set, LLM mode when it is. It can be forced with `EXTRACTOR_MODE=llm` or
`EXTRACTOR_MODE=replay`. The active mode is always shown in the UI.

**Where the saved responses come from.** They are real responses from the model,
recorded by the developer with `npm run llm:record` (requires an API key) and
committed under `data/llm-recordings/`. The recording runs the exact same prompt,
schema and API call as LLM mode, and stores the model's **raw output** — not the
final record — so in Replay mode it still goes through parsing and validation.
Evaluators never need to run the recording.

**What a saved response contains:** the raw output, the stop reason, the model id,
the recording date, token usage and a hash of the prompt and schema. If the prompt or
schema changes, a test detects the hash mismatch and asks for a new recording, so the
demo never runs on responses produced by a prompt that no longer exists.

In code, the two modes are two implementations of the same `Extractor` interface
(`LlmExtractor`, `ReplayExtractor`); the rest of the app does not know which one is
in use.

This design is inspired by the **Record & Replay** pattern used to test code that
depends on external services (e.g. VCR, Polly.js): real responses are recorded once,
then replayed deterministically.

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm run start` | Start the production build |
| `npm run lint` | Lint |
| `npm run typecheck` | TypeScript type check |
| `npm test` | Run the test suite |
| `npm run test:watch` | Re-run tests on file changes |

## Technology choices

Summary:

| Area | Choice |
|---|---|
| App framework | [Next.js](https://nextjs.org) (App Router, TypeScript) + Tailwind CSS |
| Persistence | SQLite via [`better-sqlite3`](https://github.com/WiseLibs/better-sqlite3) |
| LLM | Claude Sonnet 5.5 (`claude-sonnet-5-5`) via the official SDK |
| Schema validation | [`zod`](https://zod.dev) |
| Tests | [Vitest](https://vitest.dev) |

### App framework: Next.js

One project and one command for both UI and server-side logic (API routes call the
LLM and the database). No separate backend to set up, deploy or explain.

### Persistence: SQLite (`better-sqlite3`)

A single local file: zero setup, no account, no network, no credentials — the demo
runs right after `npm install`. Real SQL and transactions. Supported out of the box
by Next.js as a server-side package.

Alternatives considered:

- **Supabase (hosted Postgres).** Closer to a production setup, but it requires an
  account, network access and credentials to run the project, which breaks the
  reproducible, credential-free demo. Its main extras (auth, realtime, storage) are
  not needed here.
- **`node:sqlite` (built into Node).** No dependency, but still experimental: it
  prints an `ExperimentalWarning` on every start and its API may change.
- **JSON files.** No dependency, but no transactions, no queries and fragile under
  concurrent writes.
- **ORM (Prisma, Drizzle).** Not worth the extra layer for a handful of tables;
  plain SQL in a single repository module is easier to read and explain.

### LLM: Claude Sonnet 5.5

Claude Sonnet 5.5 is considered capable enough for this task: classifying intent,
extracting fields from short emails, spotting contradictions and drafting a reply.
It supports structured outputs.

Picking the model with the best cost/benefit ratio is deliberately left for after
`v1.0-minimum`: it should be a measured decision (same sample emails, compared on
accuracy, invented values, cost and latency), not an upfront guess. The model id is
configurable via environment variable, so switching does not require code changes.

Two consequences of using an LLM, regardless of the model:

- **Structured outputs guarantee shape, not truth.** The response always matches the
  JSON schema, but values must still be validated against the source text.
- **The output is not reproducible.** Sampling parameters such as `temperature`
  cannot be set on this model, so two runs on the same email may differ. This is why
  Replay mode replays saved responses instead of calling the model.

### Schema validation: zod

One schema per record type serves three purposes: it defines the output expected
from the LLM (the SDK accepts it for structured outputs), validates that output at
runtime, and provides the TypeScript types. Shape and types cannot drift apart.

### Tests: Vitest

Runs TypeScript and ESM without extra configuration, has a Jest-compatible API
(`describe`, `it`, `expect`, `vi.fn()`), and has a setup guide in the Next.js docs.
Only `vitest` is installed: tests run in the `node` environment and target
server-side logic (validation, extraction, persistence), which is where the
reliability guarantees live, so no DOM or React tooling is needed. The `@/` path
alias is mapped in `vitest.config.mts` as in `tsconfig.json`.

Jest was the first choice, for familiarity, and was dropped: even its latest
versions depend on vulnerable versions of `glob` and `minimatch` (moderate
severity, reported by `npm audit`). Forcing fixed versions with npm `overrides` left
an inconsistent dependency tree, and the fix suggested by `npm audit` is a
downgrade. Vitest installs with no vulnerabilities and no deprecation warnings.

## Assumptions

- **Domain: a SaaS company.** Emails reach the customer support / billing inbox of
  a company selling software services (subscriptions, invoices, accounts), not
  physical goods. This determines which fields are extracted.
- **Language: English only in v1.0.** Italian support is planned after
  `v1.0-minimum`.
- **Intents: a closed list.** The model must choose from a fixed set of intents
  (defined with the extraction schema), with an explicit fallback for anything
  else. It never invents a new category.
- **Email format:** plain text and HTML bodies; threads with multiple messages
  (quoted replies) are supported. Attachments are out of scope and ignored.
- **Dates and amounts use European formats** (e.g. `03/04/2026` is 3 April 2026;
  `1.234,50 €`). Euro is the only supported currency: amounts in other currencies
  are flagged, never converted.
- **Single operator, no authentication.** Users, roles and permissions are out of
  scope.
- **All sample data is fictional**: names, companies, addresses, IBANs and invoice
  numbers are invented.

## Development approach

Work happens linearly on `main`, core first:

1. **Core requirements** — intent classification, field extraction, draft reply,
   manual review; validation of dates, amounts and required fields; missing data
   kept as `null` with a reason; contradictory/incomplete messages flagged;
   reproducible demo mode without an API key; sample data, tests, README.
   When complete, this state is tagged **`v1.0-minimum`**.
2. **Improvements** — added on top, one at a time, without weakening the core.

The tag keeps the core-only version available (`git checkout v1.0-minimum`) and
the commit history shows the priorities. A tag was preferred over a long-lived
`minimum-requirements` branch: a frozen snapshot needs no maintenance, whereas two
parallel branches diverge and every fix has to be applied twice.

## Architectural decisions

- `AGENTS.md` starts with a block managed by Next.js (`nextjs-agent-rules`):
  `next dev` re-adds it whenever an AI coding agent is detected. It is kept as is.

_More to come._

## Tests

_TBD._

## Known limitations

- **`npm install` prints a deprecation warning for ESLint 9**, which comes with
  `eslint-config-next`. ESLint 10 is not supported yet by the plugins that config
  bundles (React, import, jsx-a11y): installing it causes peer dependency
  conflicts. ESLint 9 works correctly; the warning will go away when Next.js updates
  its ESLint config.

_More to come._
