# Smart Mail Extractor

Analyzes simulated emails and turns them into structured records an operator can
act on: intent classification, field extraction, draft reply and manual review.

**Live demo:** [smart-mail-extractor-omega.vercel.app](https://smart-mail-extractor-omega.vercel.app)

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
| `ANTHROPIC_CACHE_TTL` | `5m` | How long the API caches the system prompt: `5m` or `1h`. See [Prompt caching](#llm-claude-sonnet-55). |
| `DATABASE_PATH` | `data/app.db` (`/tmp/app.db` on Vercel) | SQLite database file. |

`.env.local` is git-ignored, so the key never ends up in the repository.

**Native module.** `better-sqlite3` ships prebuilt binaries for macOS, Linux and
Windows, so nothing is compiled during install. Its `node-gyp` install script is
explicitly denied in `package.json` (`allowScripts`), as are those of
`@parcel/watcher` (Tailwind), `fsevents` (Vitest watch mode on macOS) and `esbuild`
(used by `tsx`), which are also prebuilt or installed as platform-specific packages.

## Using the app

- **Inbox** (`/`): every email with its id, record status (`Checks passed`, `Needs review`,
  `Incomplete`, `Failed`, `Not extracted`), primary intent and one-line summary.
  A search box looks in the id, sender, subject, summary and text (every word must
  match); status and intent filters take several values, shown as removable chips.
  Results update as you type or tick, 10 rows per page by default (10, 25, 50 or
  100). Search, filters and page are kept in the URL, so a view can be reloaded or
  shared. The whole row opens the email; "← Inbox" returns to the same search,
  filters, page and page size.
  In Replay mode the first visit extracts every email from the recordings, in
  under a second; in LLM mode nothing is extracted automatically, since each
  extraction is a paid call.
- **Email** (`/emails/<id>`): the subject as title, with sender, date, record
  status, any problem found in the email itself (e.g. an invalid sender address)
  and, top right, **Extract** / **Extract again**. Below, two columns that scroll
  independently, so the message stays in view while checking the fields. On the
  left: missing required data (if any), an overview card with the intent, its
  rationale and the summary, the draft reply, and the message (quoted history
  folded). On the right, "Extracted data": one row per field with its value, source
  quote, conflicting values and checks, grouped into **Needs attention** (invalid,
  in conflict, with a warning, or required and missing), **Found** and, folded,
  **Not in the email**.
- **Editing**: each field and the intent have an **Edit** button that switches the
  row to a form. The operator can type a value, pick one of the conflicting values
  found in the email, or mark the value as not in the email; Cancel leaves it as it
  was, and **Restore the model's value** undoes earlier edits. A change is saved
  next to the model's answer, never over it, goes through the same checks as a
  model value, and the status updates at once, in the inbox too. Edited fields carry an **Edited** badge and show the model's original value.
- **Draft reply**: under the summary, a reply generated from the record (see
  [how it is built](#why-this-structure)); it follows the corrections. Like a field,
  it can be **edited**: the operator's version is kept with an **Edited** badge and
  can be put back to the generated draft; if a later correction changes the
  generated draft, a notice offers the new version. Copy puts it on the clipboard;
  nothing is sent.
- **Extract again** creates a new extraction (in LLM mode, a paid API call); edits
  stay with the previous one.

## Demo

A five-minute tour in Replay mode (no API key): `npm run dev`, open
[http://localhost:8924](http://localhost:8924), or use the
[live demo](https://smart-mail-extractor-omega.vercel.app), where corrections are
temporary (see [Known limitations](#known-limitations)). Every email is extracted from the
recordings on the first visit. Each step shows one behaviour; to open an email,
type its id in the inbox search box (e.g. `gen-005`).

| # | Email | What to look at |
|---|---|---|
| 1 | Inbox | 300 emails: 228 `Checks passed`, 37 `Needs review`, 35 `Incomplete`. Tick the `Incomplete` status filter, then the `Needs review` one |
| 2 | gen-205 "Refund to replacement bank account" | `Checks passed`: every value has its quote from the email, the IBAN passes the checksum, the draft reply states only checked values |
| 3 | gen-005 "STOP CHARGING ME" | `Incomplete`: the account ID is required for a cancellation and the email does not give one. It stays empty (not guessed), a red alert says so, and the draft reply asks the customer for it |
| 4 | gen-038 "Re: Outstanding balance reminder" | Contradictory data in an HTML thread: two amounts (240.00 and 204.00 EUR) and two charge dates. Both fields are `contradictory`, with every candidate and its quote; the draft reply asks the customer which one is right |
| 5 | gen-296 "Request for payment certificate for public funding" | An IBAN with the wrong length for its country (planted on purpose): `invalid`, listed under "Needs attention", never stated in the reply |
| 6 | gen-061 "Unexpected renewal after trial" | The sender address is invalid (a space in it): flagged at ingestion, kept as received. The charge date the model gave cannot be read back from its quote ("this morning I received an invoice"), so it is flagged for a manual check instead of trusted |
| 7 | gen-010 "Collaboration opportunity" | An unsolicited offer: intent `no_action`, no draft reply |
| 8 | gen-049 "Request for deletion of my personal data" | **A known limit.** `Checks passed`, yet the company name is wrong: Trenvora Solutions is the sender's *former* employer, and the email is written in a personal capacity. The quote is genuine, so no check can object. This is why the status says "checks passed" and not "ready", and why every value shows its quote to the operator |
| 9 | Back to gen-005 | **Operator correction.** Click "Edit" on the account ID and enter `ACC-12345`: the field gets an "Edited" badge with the model's value below it, the record becomes `Checks passed` and the draft reply stops asking for the ID. "Restore the model's value" undoes it. Edit the draft reply too: your text is kept, and if a later correction changes the generated draft, a notice offers the new version |

Failed extractions do not appear in the demo, because every recorded answer is
usable. How each kind of failure is handled is shown by the tests (see
[Simulated model errors](#simulated-model-errors)).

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

**How saved responses are found.** Each recording is stored under a **request
fingerprint**: a hash of everything that determines the model's answer — model id,
prompt, output schema and email content. Replay mode computes the fingerprint of the
request it is about to make and looks it up. If the prompt or the schema changes,
the fingerprint changes and no recording matches: the app reports a missing
recording instead of silently replaying an answer to a prompt that no longer exists.
A test checks that every sample email has a recording for the current fingerprint.

**What a saved response contains:** the fingerprint, the raw output, the stop
reason, the model id, the recording date and token usage.

In code, the two modes are two implementations of the same `LlmProvider` interface
(`AnthropicProvider`, `ReplayProvider`, in `src/infrastructure/llm/`). The
extraction module only sees the interface and does not know which one is in use;
any other LLM call (e.g. a generated draft reply) gets Replay mode for free.

**When the model fails.** An extraction never throws for an unusable answer.
API errors, missing recordings, refusals, answers cut off by the token limit,
invalid JSON and answers that do not match the schema are all stored as an
extraction with an error message and a `failed` record, so the operator sees them
instead of the email silently disappearing. The raw answer is always kept.

**Refusals.** Calls use the API's server-side fallback (`fallbacks: "default"`): if
the model declines a request, the API retries it on a fallback model within the
same call. The model that actually answered is stored with the extraction. A refusal
that survives the fallback becomes a `failed` record.

This design is inspired by the **Record & Replay** pattern used to test code that
depends on external services (e.g. VCR, Polly.js): real responses are recorded once,
keyed by the request that produced them, then replayed deterministically.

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
| `npm run llm:record` | Record the model's answers to the sample emails for Replay mode (needs `ANTHROPIC_API_KEY`; resumable; `-- --limit N`, `-- --only gen-001,gen-002`, `-- --force`) |
| `npm run eval` | Measure the recorded answers against the hand-labelled emails in `data/expected/`; writes [data/expected/evaluation.md](data/expected/evaluation.md). No API call |
| `npm run db:reset` | Delete the local database; it is recreated with the sample emails on the next start (stop the dev server first) |
| `npm run data:fill-placeholders` | Fill the placeholders in the generated emails with fictional values (see [data/generated/README.md](data/generated/README.md)) |

## Technology choices

Summary:

| Area | Choice |
|---|---|
| App framework | [Next.js](https://nextjs.org) (App Router, TypeScript) + Tailwind CSS |
| Persistence | SQLite via [`better-sqlite3`](https://github.com/WiseLibs/better-sqlite3) |
| LLM | Claude Sonnet 5.5 (`claude-sonnet-5-5`) via the official SDK |
| Schema validation | [`zod`](https://zod.dev) |
| Tests | [Vitest](https://vitest.dev) |
| Scripts | [tsx](https://tsx.is) |

### App framework: Next.js

One project and one command for both UI and server-side logic (Server Actions and
server components call the LLM and the database). No separate backend to set up,
deploy or explain.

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

**Prompt caching.** The system prompt (instructions, intents, fields) is the same
for every email and makes up most of the input, about 4,000 of 4,400 tokens. It is
marked for caching, so calls made within a few minutes of each other read it at 5%
of the input price. The answer does not change. Recording the 300 sample emails cost
about $2.10 instead of about $4.40 without caching; most of what remains is
the output (about 600 tokens per email), which caching does not reduce.

The cache lasts 5 minutes, renewed by every call that reads it, or 1 hour
(`ANTHROPIC_CACHE_TTL`). Writing it costs 1.25× the input price for 5 minutes and 2×
for 1 hour; reading it costs 0.05×. The right duration depends on the traffic:

| Traffic | Duration | Why |
|---|---|---|
| Calls in quick succession (recording, a backlog) | `5m` (default) | The cache never expires between calls, and writing it is cheaper |
| Steady but sparse, e.g. one email every 5 minutes | `1h` | A 5-minute cache would keep expiring: every call would write it again at 1.25×, costing more than no cache at all. With 1 hour, one write serves about 11 reads |
| Rare, gaps over an hour | either | Almost every call writes the cache; the extra cost is small |

A further option for production, not implemented: emails rarely need an answer
within seconds, so collecting them and sending them through the Message Batches
API halves the price of everything, output included, at the cost of a delay.

Two consequences of using an LLM, regardless of the model:

- **Structured outputs guarantee shape, not truth.** The response always matches the
  JSON schema, but values must still be validated against the source text.
- **The output is not reproducible.** Sampling parameters such as `temperature`
  cannot be set on this model, so two runs on the same email may differ. This is why
  Replay mode replays saved responses instead of calling the model.

### Scripts: tsx

Scripts that reuse the app's modules (e.g. `llm:record`) are TypeScript files that
import them through the `@/` alias. Node runs TypeScript natively but does not
resolve `tsconfig` path aliases; `tsx` does, as a single development dependency.
Simple scripts with no app imports (`db:reset`, `data:fill-placeholders`) run with
plain `node`.

### Schema validation: zod

One schema per record type serves three purposes: it defines the output expected
from the LLM (the SDK accepts it for structured outputs), validates that output at
runtime, and provides the TypeScript types. Shape and types cannot drift apart.
The extraction has two schemas, the model's answer and the shape used by the app,
for a reason explained in [Extracted fields](#extracted-fields).

### Tests: Vitest

Runs TypeScript and ESM without extra configuration, has a Jest-compatible API
(`describe`, `it`, `expect`, `vi.fn()`), and has a setup guide in the Next.js docs.
Only `vitest` is installed: tests run in the `node` environment and target
server-side logic (validation, extraction, persistence), which is where the
reliability guarantees live, so no DOM or React tooling is needed. The `@/` path
alias is mapped in `vitest.config.mts` as in `tsconfig.json`.

Jest was the first choice, for familiarity, and was dropped: its latest versions
depend on versions of `glob` and `minimatch` that `npm audit` reports as
vulnerable, with no clean fix. Vitest installs with no vulnerabilities.

## Sample data

All data is fictional and committed, so the app and the tests work right after
`npm install`.

| Folder | Content |
|---|---|
| [`data/generated/`](data/generated/README.md) | 300 synthetic support emails for the fictional SaaS company "Tallyo" (plain text and HTML, single messages and threads), generated in three rounds: two to define and check the intents, one for sensitive data. IBANs and VAT numbers are filled in by a script with fictional values, a third of them invalid on purpose; anomalies from the generation (invalid sender addresses, odd text) are kept as test cases. How they were made is in [data/generated/README.md](data/generated/README.md) |
| `data/llm-recordings/` | The model's raw answers to the 300 emails, one file per request fingerprint, used by Replay mode and by the tests (see [Run modes](#run-modes-llm-mode-and-replay-mode)) |
| `data/expected/` | The expected intent and fields of 42 emails, and the evaluation report generated from them (see [Tests](#tests)) |

The local database (`data/app.db`) is not committed: it is created with the sample
emails on first start.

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

## Intents

Every email gets one **primary intent** (the main request the operator has to
handle) and zero or more **secondary intents** (other requests explicitly made in
the same email). Intents come from a closed list; the model never invents one.

| Intent | Use when the sender… |
|---|---|
| `billing_issue` | questions or disputes a charge, invoice, payment, VAT or credit note |
| `refund_request` | explicitly asks for money back |
| `subscription_change` | wants to change plan, billing frequency, seats or trial period |
| `cancellation` | wants to cancel the subscription, or to revoke a scheduled cancellation |
| `account_access` | cannot log in: password, two-factor authentication, ownership of the account |
| `account_update` | wants stored data changed: company details, billing email, payment method, bank account, VAT number, communication preferences |
| `technical_issue` | reports unexpected behaviour or a malfunction (bug, error, outage) |
| `how_to_question` | asks how to perform an action, use a feature or configure the product |
| `feature_request` | explicitly suggests, requests or expresses a need for new functionality |
| `sales_inquiry` | is a prospect: pricing before buying, quotes, demos, tenders |
| `legal_compliance` | raises a legal or compliance matter: data protection rights (GDPR), compliance documents (DPA, vendor or insurance questionnaires), intellectual property, terms of service |
| `security_report` | reports unauthorized access, exposed data or a suspected fraudulent invoice |
| `no_action` | sends a message that needs no handling: bounces, auto-replies, spam, unsolicited offers, plain feedback |
| `other` | sends a genuine message outside all the above (partnerships, job applications, research requests) |

Choosing the primary intent:

- **The primary intent is the request whose resolution is the sender's main
  objective.** If several independent requests are equally important, it is the
  first explicit request in the latest message. The primary intent is never
  repeated among the secondary ones (validation warns if it is).
- **Only active requests count.** Background information, and requests that are
  negated, withdrawn ("I no longer want a refund"), hypothetical or already
  resolved, are not intents.

Rules for borderline cases:

- **`security_report` takes precedence** over any other intent: a security problem
  is never filed as a technical issue.
- **`refund_request` only when money back is explicitly requested**; any other
  question about charges is `billing_issue`.
- **`technical_issue` / `how_to_question` / `feature_request` are told apart by
  what the sender writes**, not by what Tallyo can do: unexpected behaviour,
  "how do I…", or an explicit request for new functionality. The model does not
  know Tallyo's features and must not guess them.
- **`sales_inquiry` is for prospects.** Existing customers asking about plans are
  `subscription_change` (if they want a change) or `how_to_question`.
- **`account_update` changes stored data**; changes to what the customer pays for
  are `subscription_change`.

How the list was defined: an initial list of 9 intents was tested on 100 synthetic
emails generated by a different model (see
[docs/email-generation-prompt.md](docs/email-generation-prompt.md)). Only 39 emails
fitted clearly; the generic intents (`general_inquiry`, `other`) held almost half
of them. Splitting those groups into the current 14 intents brought clear fits to
90, with 10 ambiguous cases and none left without an intent.

The list was then checked on a second round of 100 emails that had not been used to
build it: 87 clear fits, 13 ambiguous, none without an intent. That round also
showed legal requests unrelated to privacy, so the intent first drafted as
`privacy_compliance` was broadened into `legal_compliance`. Details in
[data/generated/taxonomy-review.md](data/generated/taxonomy-review.md).

## Extracted fields

Every field is optional: a value that is not in the email stays `null` with a
reason, and is never estimated.

**Shape of each extracted field.** In the app (validation, record, database, UI)
every field is:

| Part | Content |
|---|---|
| `value` | the normalised value, or `null` |
| `source_quote` | an exact, contiguous excerpt of the email that supports the value; it may show the value as originally written ("yesterday", "1.234,50 €") |
| `missing_reason` | why the value is `null` (e.g. "not mentioned") |
| `alternatives` | other, conflicting values for the same field and role found in the email, each with its quote |

The quote lets validation check every value against the email text and lets the
operator see where it came from. `alternatives` lets the model report a
contradiction (e.g. "24/02" and "26/02" for the same charge) instead of silently
picking one. When the sender corrects themselves, the current value goes in `value`
and the others in `alternatives`; when no value is clearly current ("either 12 or 13
November"), `value` stays `null` and all candidates go in `alternatives`. Values with
different roles (current plan, requested plan) are separate fields, never
alternatives. The field's status is then computed by code, not by the model.

**What the model returns is shaped differently.** Structured outputs reject
schemas whose compiled grammar is too large; the limit is not documented. The
shape above, repeated for 21 fields, is rejected, and so is a version with a typed
list per field, even with only 10 fields (measured on `claude-sonnet-5-5`). So the
model answers in a shape with the same content whose parts are defined once
(`ModelOutputSchema`):

- **one flat list of entries** `{field, value, currency, source_quote, current}`:
  no entry when the email does not give the value, one entry marked `current` for a
  plain value, several for a conflict, with `current` on the value the sender
  currently asserts (none when no value is clearly current);
- **one list of reasons** for missing values, `missing: [{field, reason}]`.

A small pure function (`fromModelOutput`, in `modules/extraction`) turns this into
the shape above, so validation and everything after it never see the model's shape.
It only moves and converts data: exactly one current entry becomes the value,
anything else leaves the value `null` with every entry as an alternative, and a
reason the model did not give stays `null` (validation flags it). Values arrive as
text: amounts and counts are converted to numbers, and one that is not a plain
number ("about 90") is dropped with a reason saying so, never guessed. The model's
answer is stored as received (`raw_output`), next to the converted one.

**The model's output schema checks shape, not content.** Values with a format
(account IDs, IBANs, dates, plans) are plain strings in the schema sent to the API
(`src/modules/extraction/extraction.schema.ts`); their format is checked by
`modules/validation`. If the schema rejected a malformed value, the whole response
would be discarded and the operator would see nothing; this way the value reaches
the operator flagged. It also fits a constraint of structured outputs, which do not
support constraints such as regex patterns or numeric ranges.

### From the email headers (not extracted by the LLM)

`sender_email`, `sender_name`, `received_at`. These are read deterministically
during ingestion: there is no reason to ask a model for data that is already
structured.

### Common to all intents

| Field | Type | Deterministic check |
|---|---|---|
| `customer_name` | text | in its quote, or the sender's name |
| `company_name` | text | in its quote |
| `account_ids` | list of `ACC-#####` | format, in its quote. A list because agencies write about several accounts in one email |
| `deadline` | date | valid date, re-read from its quote. Deadlines appear across all intents ("before 25/03", "by 17 April") |
| `summary` | one line of text | none: it is **generated, not extracted** (see below) |

**Why `summary` exists, and why it is treated differently.** The operator works
from a list of emails and needs to understand each one at a glance, without
opening it; neither the subject line (often vague: "Still waiting", "Quick
question") nor the intent alone is enough. `summary` is the only field the model
*writes* rather than copies from the email, so it cannot be checked against the
source text the way the other fields are. For this reason it is labelled as
generated in the UI, it is never used to fill or validate other fields, and it
carries no data that is not also available as an extracted field.

### Specific to an intent

| Intent | Fields |
|---|---|
| `billing_issue` | `invoice_number`, `amount`, `charge_date`, `vat_number` |
| `refund_request` | `invoice_number`, `refund_amount`, `charge_date`, `iban` |
| `subscription_change` | `current_plan`, `requested_plan`, `billing_frequency`, `seats`, `effective_date` |
| `cancellation` | `effective_date` |
| `account_update` | `update_type`, `new_value`, `iban`, `vat_number` |
| `technical_issue` | `error_message` (copied verbatim, in its quote), `occurred_at` |
| `sales_inquiry` | `team_size`, `plan_of_interest` |
| all other intents | common fields only |

Field formats and checks ("in its quote": the value must appear in its source
quote, see [Validation results](#validation-results)):

| Field | Format | Deterministic check |
|---|---|---|
| `invoice_number` | `INV-YYYY-NNNN` | format, in its quote |
| `amount`, `refund_amount` | `{ amount, currency }` | amount > 0; currency is the ISO code of the currency written in the email, `null` if none is written (never assumed); anything but EUR is flagged, never converted |
| `charge_date`, `effective_date`, `occurred_at` | date | valid date; relative dates ("yesterday") are resolved by code from `received_at`, not by the model. A day and month without a year take the year of the sending date; dates that cannot be resolved to one day ("last month", "the 15th") stay `null` |
| `current_plan`, `requested_plan`, `plan_of_interest` | `Starter` \| `Pro` \| `Business` | closed list, in its quote |
| `billing_frequency` | `monthly` \| `yearly` | closed list, supported by a word in its quote |
| `seats`, `team_size` | integer | > 0, written in its quote (digits or words) |
| `iban` | IBAN | length for the country and mod-97 checksum, in its quote |
| `vat_number` | EU VAT number | country prefix and number structure (format only, see Known limitations), in its quote |
| `update_type` | `company_details` \| `billing_email` \| `payment_method` \| `bank_account` \| `vat_number` \| `user_email` \| `communication_preferences` \| `other` | closed list |
| `new_value` | text | email format when `update_type` is `billing_email` or `user_email`; in its quote for email addresses and company details. A new IBAN or VAT number goes in `iban` / `vat_number`, not here, so every value has one place |

### Required fields

A missing required field makes the record **incomplete**: nothing is guessed, and
the draft reply asks the customer for the missing data.

| Intent | Required |
|---|---|
| `billing_issue` | `account_ids` **or** `invoice_number` |
| `refund_request` | `account_ids` and (`invoice_number` **or** `refund_amount`) |
| `subscription_change` | `account_ids` and at least one of `requested_plan`, `billing_frequency`, `seats` |
| `cancellation` | `account_ids` |
| `account_update` | `account_ids`, `update_type`, and the new value (`new_value`, `iban` or `vat_number`, depending on the type) |
| `technical_issue` | `account_ids` |
| all other intents | none |

### Validation results

Validation (`src/modules/validation/`) runs without any LLM. Every problem it finds
is an **error** (the value is wrong) or a **warning** (the value needs a human look
but is not necessarily wrong), with a message written for the operator.

**Grounding.** Every source quote, including those of alternatives, must appear in
the email (subject, sender or body, as shown to the model); whitespace differences
are ignored, nothing else is. A quote that cannot be found is an error: the value
may be invented. So is a value with no quote at all: it cannot be traced to the
email, so it never satisfies a required field. (Values set by the operator have no
quote by design and skip this check.)

**Copied values must appear in their own quote**, as whole words (ignoring case,
spaces and punctuation), so a genuine quote cannot carry a different value ("Invoice:
INV-2026-0941" with value INV-2026-0942, or "My name is Alice." with value
"Invented Person"). Which fields this applies to is a policy, because some values
legitimately differ from the text:

| Fields | Policy |
|---|---|
| Account IDs, invoice numbers, IBANs, VAT numbers, company name, error message, plans | **Copied**: the value must be in its quote as whole words. A shorter value is fine ("Sophie" from "Sophie Delvane"), part of a word is not ("Pro" inside "approved") |
| Customer name | **Copied**, but it may also come from the sender's name in the headers: the model often completes a first name in the signature ("Rosa") with the full name of the sender. Both are in the email |
| New value of an account update | **Copied** when it is an email address or company details; for a payment method or preferences it describes the change in the model's words, so it is not checked |
| Dates and amounts | **Re-read** from the quote by code (below) |
| Seat and team counts | **Written** in the quote, in digits or in words ("15 seats", "fifteen users"), compared as whole numbers: 6 is not in "sixteen", 5 is not in "twenty-five" |
| Billing frequency | **Interpreted** ("annual" → yearly), but the quote must contain a word that supports it (month, monthly / year, yearly, annual) |
| Update type | **Interpreted**: a category, checked against the closed list only. The operator sees the quote |

Measured on the 300 recorded answers, this policy flags one correct value: a team
size of 1 from "just me? No employees.", a sound inference that is not written
down, which the operator confirms with one click. Applying the copy check to
customer names without the sender's name would have flagged 57 correct names. A genuine quote does not prove the value is the right one, though (see
Known limitations).

Dates and amounts are not only checked for format: they are **read again from the
source quote by code** and must match it. If the model returns `2026-02-26` but the
quote says "24/02/2026", that is an error. Digits that belong to an identifier or a
date are not read as amounts, so a quote like "Invoice: INV-2026-0941" cannot back an
amount of 2026. Relative dates ("yesterday", "last
Tuesday", "end of the month") are resolved by code from the sending date. A numeric
date whose day and month could be swapped (03/04/2026) gets a warning, since the
European reading is an assumption, unless the other reading is impossible (a
charge dated after the email was sent). A date written without a year ("5 January")
takes the year of the email; for a deadline or a start date that then falls before
the email, the year is probably wrong and gets a warning instead of a guess. A quote
the code cannot read gets a warning ("check manually") rather than being trusted.

**Missing values need a reason only where they matter.** A missing value without a
reason gets a warning, but only for fields relevant to the email's intents (common
fields plus those of the primary and secondary intents, as listed above). The model
explains what is missing for the request at hand and skips the rest: an IBAN absent
from a login problem is normal and gets no warning.

Each field gets a status:

| Status | Meaning |
|---|---|
| `missing` | no value (with the model's reason) |
| `invalid` | at least one error |
| `contradictory` | the email contains conflicting values for the field, with or without one marked as current; the operator decides. A conflict without a current value does not satisfy a required field |
| `valid` | no error and no conflict |

Each record gets a status:

| Status | Meaning |
|---|---|
| `failed` | the extraction produced no usable output (API error, refusal, response not matching the schema); nothing to validate |
| `incomplete` | a required field is missing or invalid: the draft reply must ask for it |
| `needs_review` | all required data is there, but some value has an error, a conflict or a warning |
| `ready` | no issue found by the deterministic checks; shown as **Checks passed** in the UI |

`ready` means "no check failed", not "certainly correct": comprehension errors (a
wrong intent, a value attributed to the wrong person) are invisible to these
checks and are left to operator review. For this reason the UI says **Checks
passed** rather than "Ready": it must not suggest that an operator has already
reviewed the record.

Required fields are checked for the **primary** intent only: the fields of a
secondary intent are validated, and a missing one gets a warning, but it adds no
requirement.

**How the fields were chosen.** They follow what the 200 generated emails actually
contain: account IDs (91 emails), dates in several formats including relative ones
(23), euro amounts (51), plans and billing frequencies, invoice numbers, more than
one account in the same email (5). IBANs and VAT numbers never appear, most likely
because the generation prompt forbade real-looking values; they are kept because
they are realistic in this domain (refunds to a bank account when the card is
closed, reverse-charge VAT for EU businesses), and a third round of 100 emails
added them, with fictional values filled in by a script (see
[Sample data](#sample-data)).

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

## Architecture

```
src/
  app/                    routing only: pages and their Server Actions, kept thin
  components/             UI, organised with atomic design
    atoms/                generic building blocks (button, badge, input)
    molecules/            small compositions (a field row: value + status + source quote)
    organisms/            domain-aware sections (email list, extraction panel, review form, reply draft)
    templates/            page layouts (inbox, email detail)
  modules/                domain logic, no React
    email/                email schema, ingestion (HTML to text, quoted messages, header checks), repository
    extraction/           output schema, prompt, extraction through the LLM provider
    validation/           IBAN, VAT, dates, amounts, grounding, required fields, record status
    record/               record = extraction + operator corrections, repository
    reply/                draft reply (asks for missing required fields)
    evaluation/           comparison of extractions with hand-labelled expectations
  infrastructure/
    database/             SQLite connection, migrations
    llm/                  LlmProvider interface, AnthropicProvider, ReplayProvider, request fingerprint
  workflows/
    process-email.ts      ingestion -> extraction -> validation -> record; corrections
    inbox.ts              the inbox list, with each email's current status
    app-context.ts        database, provider and model for the running app
  config/
    env.ts                environment variables, validated at startup
  scripts/                data and maintenance scripts (fill placeholders, record LLM responses, reset DB)
data/
  generated/              the 300 generated emails
  llm-recordings/         recorded LLM responses for Replay mode
  expected/               hand-written expected extractions, for tests and model comparison
```

### Dependency rules

| Layer | May depend on | Must not depend on |
|---|---|---|
| `modules/validation` | module schemas | `extraction`, `infrastructure`, anything that calls the LLM |
| `modules/extraction` | schemas, the `LlmProvider` interface | concrete providers (Anthropic, replay) |
| other `modules/*` | schemas, `infrastructure/database` (repositories only) | `components`, `app` |
| `workflows` | modules, infrastructure | `components`, `app` |
| `components` | module schemas (types) | `infrastructure`, repositories |
| `app` | `workflows`, repositories, `components` | `infrastructure` directly |

SQL lives only in repositories. Tests sit next to the code they test
(`iban.ts`, `iban.test.ts`).

### Data model

Four tables, and **nothing is ever overwritten**:

| Table | Content | Written |
|---|---|---|
| `emails` | the source email, as received | once, never modified |
| `extractions` | one row per extraction: provider, model, request fingerprint, the model's raw answer, the parsed output (or the error that prevented it), the validation result and the record status | a new row every time an email is (re)extracted |
| `corrections` | operator changes, one field (or the intent) per row, with an optional note; `kind` is `set` (a new value) or `revert` (back to the model's value) | a new row for every change, undo included |
| `reply_edits` | the operator's version of the draft reply, with the generated draft it was based on; a row without text means "back to the generated draft" | a new row every time the reply is saved |

The **record** the operator works on is not a table: it is computed
(`modules/record/record.ts`) as the latest extraction with the corrections applied
in order, then validated again. This keeps the model's original answer next to
every operator change, which is what makes it possible to measure, for example, how
often operators correct a given field — the main signal for detecting extraction
errors in production. A corrected value goes through the same format checks as a
model value; only the source-quote warnings are skipped, since an operator value has
no quote by design.

**Reply edits are kept like corrections.** The operator's reply is stored next to
the generated draft it started from. Comparing that draft with the current one
tells whether a later correction changed it, so the operator can be told instead
of having their text replaced; and comparing generated and sent text shows which
templates operators rewrite most.

**Corrections belong to the extraction they were made on.** Re-extracting an email
(e.g. after a prompt change) creates a new extraction that starts without
corrections: an operator's fix answered the previous model output, and carrying it
over could silently hide what the new one says. The same holds for reply edits. The
earlier extraction, its corrections and its reply edits stay in the database.

**The pipeline** (`workflows/process-email.ts`) reads the email, runs ingestion,
extraction and validation, and saves the result as a new extraction; a failed
extraction is saved too, as a `failed` record. On first start in Replay mode, every
sample email is extracted from the recordings (`processUnprocessed`), which takes
under a second.

The schema is versioned with SQLite's `PRAGMA user_version` and an ordered list of
migrations (`infrastructure/database/migrations.ts`), applied on startup. The
database file (`data/app.db`) is git-ignored and recreated with the sample emails
when missing; tests use an in-memory database.

### Why this structure

- **Domain modules.** Code is grouped by concept (email, extraction, validation,
  record, reply) rather than by technical layer, so everything about a concept is in
  one place. Each module contains only the files it needs: there is no mandatory
  `types` / `service` / `repository` set per module, and types are inferred from the
  zod schemas (`z.infer`) instead of being declared twice.
- **Validation is a module of its own**, not part of extraction. It works on data
  and does not know where the data came from, so it is fully testable without an
  LLM. This separation is the core of the reliability guarantees: model output is
  never trusted, and the code that checks it must not depend on the code that
  produces it.
- **Infrastructure is isolated.** Database and LLM access sit behind small
  interfaces in `infrastructure/`. Domain modules never import the Anthropic SDK or
  `better-sqlite3` directly (repositories excepted for the database), so the LLM
  can be swapped for recorded responses, and the database for an in-memory one in
  tests.
- **Replay at the provider level.** Recording raw API responses keyed by request
  fingerprint (see Run modes) makes replay a pure infrastructure concern: the
  extraction code is identical in both modes, and stale recordings are detected
  automatically when the prompt or schema changes.
- **A single workflow file** wires the steps together. It is the only place that
  knows the whole pipeline, which makes the flow readable top to bottom.
- **Configuration validated at startup** (`config/env.ts`): a missing or malformed
  variable fails immediately with a clear message, instead of failing later deep in
  the code.
- **Atomic design for the UI.** Components are organised by granularity: atoms and
  molecules are generic and reusable, organisms may know the domain (an extraction
  panel knows what an extracted field is), templates define page layouts. Pages
  stay in `app/`, because that is where Next.js routing lives.
- **No catch-all `utils` module.** Helpers live in the module that owns them.
- **The draft reply uses templates, not an LLM** (`modules/reply`): a fixed opening
  per intent, then what to ask, then a fixed closing.
  - It **states** a value only if the value passed every check with no warning.
  - It **asks for** missing required data, and **asks to confirm** invalid values,
    unresolved conflicts and ambiguous dates ("did you mean 3 April 2026 or 4 March
    2026?").
  - It **leaves out** other uncertain values (e.g. a date that could not be read back
    from its quote) and the model's own errors (an invented quote is not the
    customer's to confirm): the operator handles them.

  A value that passes every check can still be wrong (taken from the wrong person)
  and would then be stated: that is why the reply is a draft for the operator. The
  same record always gives the same text, so it is testable and free in Replay
  mode; the cost is a plainer tone.
- **Server Actions are passed to components as props.** The page imports its
  actions and hands them to the forms, so components never import from `app/`. Each
  action checks its input (`modules/record/correction-input.ts`, a pure tested
  function) before calling a workflow: an action is a public POST endpoint.
- **Colour tokens for light and dark mode.** Components use named colours
  (`bg-surface`, `text-fg-muted`, `border-line`, `text-danger`…) defined once in
  `app/globals.css` with a light and a dark value; dark mode follows the operating
  system. No component hard-codes a grey.
- **State in the URL, little client code.** Search, filters and page live in the
  URL; the inbox filter bar and page-size selector are small client components that
  only update it, and the server renders the matching page. Corrections are HTML
  forms posting to Server Actions; the correction forms are client components only
  to show the action's error message.
- **Database reads happen at request time.** `better-sqlite3` is synchronous, and
  with Cache Components (Next.js 16) synchronous work is prerendered at build time.
  Pages call `connection()` before reading, inside `<Suspense>`, so they always show
  the current data.

Alternatives considered:

- **Pure technical layers** (`ingestion/`, `extraction/`, `validation/`,
  `persistence/`, `pipeline/`): clear dependencies, but the code for one concept
  (e.g. records) ends up spread across several folders.
- **Feature modules containing everything** (types, schema, service, repository,
  validators and components inside each module): high cohesion, but validators
  inside the extraction module would couple validation to the LLM code, components
  inside modules conflict with atomic design, and the fixed set of files per module
  adds boilerplate with little content.

## Architectural decisions

The main decisions, each explained in the section linked.

| Decision | Where |
|---|---|
| Model output is never trusted: every value carries a quote, and code checks the quote, re-reads dates and amounts, checks formats and checksums. Validation never imports LLM code | [Validation results](#validation-results), [Dependency rules](#dependency-rules) |
| Missing stays missing (`null` with a reason); conflicts are kept as alternatives for the operator | [Extracted fields](#extracted-fields) |
| The model answers in a flat list (the API's schema-size limit); one pure function turns it into the app's shape | [Extracted fields](#extracted-fields) |
| Record & Replay: real answers recorded once, keyed by request fingerprint, replayed through the same validation | [Run modes](#run-modes-llm-mode-and-replay-mode) |
| Nothing is overwritten: the record is the latest extraction plus the operator's corrections | [Data model](#data-model) |
| The draft reply comes from templates and states only values with no error and no warning | [Why this structure](#why-this-structure) |
| Prompt caching with a configurable duration | [LLM: Claude Sonnet 5.5](#llm-claude-sonnet-55) |
| Domain modules, isolated infrastructure, atomic design for the UI | [Architecture](#architecture) |

`AGENTS.md` starts with a block managed by Next.js (`nextjs-agent-rules`): `next
dev` re-adds it whenever an AI coding agent is detected. It is kept as is.

## Tests

```bash
npm test             # the whole suite: no API key, no network, about 2 seconds
npm run typecheck
npm run lint
npm run eval         # measure the recorded answers against the labelled emails
```

Everything runs offline. Tests that need the model use either a fake provider
written in the test or the **recordings** in `data/llm-recordings/`, the same
ones Replay mode uses. Database tests use an in-memory SQLite database.

### What is tested

The suite has about 385 tests, grouped by layer. Validation has the most because
the reliability guarantees live there, and it is tested without any LLM.

| Layer | What the tests check |
|---|---|
| Ingestion (`modules/email`) | dataset schema, invalid sender addresses, HTML to text, splitting the latest message from the quoted history (several reply-header formats, forwarded emails) |
| Extraction (`modules/extraction`) | prompt contents, the output schemas, the conversion of the model's flat list into fields (one current value, conflicts, amounts that do not parse, missing reasons never made up), every kind of unusable answer; and that every sample email has a recording for the current prompt, schema and model |
| Validation (`modules/validation`) | grounding (quotes in the email, copied values in their own quote), dates read again from the quote (numeric, written, relative, ambiguous day/month), amounts (European and English separators, currency), IBAN and VAT checksums and formats, required fields per intent, field and record statuses |
| Records and corrections (`modules/record`) | corrections and reverts applied over the model's values, parsing what the operator types |
| Draft reply (`modules/reply`) | only values with no error and no warning are stated; missing data is asked for; invalid, conflicting or ambiguous values are asked to be confirmed; the operator's edits are kept |
| Infrastructure | Anthropic provider (request, caching, errors), request fingerprints, Replay provider, database migrations |
| Workflows and UI | the whole pipeline, corrections refused on a stale page, inbox search, filters and pagination, Server Actions, and three components with logic (field row, draft reply, inbox URL) |

### Simulated model errors

`src/workflows/simulated-errors.test.ts` gives the pipeline answers that are
wrong on purpose, about real sample emails, and checks what the system does with
each one, from extraction to draft reply.

| Simulated error | What the system does |
|---|---|
| A value whose quote is not in the email | `invalid`; never stated in the reply |
| An identifier that differs from its genuine quote | `invalid` (`value_not_in_quote`) |
| A name that is neither in its genuine quote nor in the sender's name ("My name is Alice." → "Invented Person") | `invalid`; the reply greets the sender by the name in the headers |
| A date whose day and month could be swapped | warning; the reply asks which reading is right instead of stating it |
| An amount or date that does not match its quote | `invalid` |
| An amount taken from the digits of an identifier ("Invoice: INV-2026-0941" → 2026 EUR) | `invalid`; never stated in the reply |
| A seat count the quote does not contain | `invalid` |
| A value with an empty quote (an IBAN, an account ID) | `invalid`; an account ID without a quote does not satisfy the required field, and the reply asks for it |
| An IBAN copied correctly but with a wrong checksum | `invalid`; the reply asks the customer to confirm it |
| A made-up value for a required field | record `incomplete`; the reply asks for the value and does not mention the invented one |
| A required field skipped without a reason | record `incomplete`, with a warning |
| Two conflicting values, none marked current | `contradictory`; the reply asks which one is right |
| Refusal, cut-off answer, empty answer, invalid JSON, a field or intent outside the schema, an API error | record `failed`, with the cause shown; no reply |
| Two requests in one email (gen-001), both recognised | the secondary request's fields are checked too (an invented one is caught) and the reply acknowledges it |
| Two requests, the secondary one recognised but its fields missed | no requirement is added; a warning shows the gap |
| Prompt injection that dictates a value | **not caught**: the value is in the email, so it passes; the operator sees its quote |
| A wrong but plausible intent | **not caught**; the operator corrects it |
| The right kind of value for the wrong person | **not caught** (genuine quote) |
| Two requests, the second one not recognised at all | **not caught**: its fields are simply empty |

The rows marked **not caught** are the errors no automatic check can catch: the
tests document them rather than hide them.

### Evaluation against labelled emails

`data/expected/expected-extractions.json` holds the expected intent and fields of
42 sample emails, chosen to cover all 14 intents and every planted anomaly
(invalid IBANs and VAT numbers, invalid senders, conflicts, HTML, forwarded
emails, relative dates, bounces, auto-replies). Where an email can be read in
two ways, the labels list every acceptable intent, and debatable fields are
excluded with `ignore`. `npm run eval` compares the recorded answers with the
labels and writes [data/expected/evaluation.md](data/expected/evaluation.md).
For each wrong or invented value it also records whether validation flagged it,
because an error the operator is warned about does much less harm than one that
looks fine.

Results with `claude-sonnet-5-5`:

| Measure | Result |
|---|---|
| Extractions failed | 0 of 42 |
| Primary intent acceptable | 42 of 42 |
| Fields scored | 252: 118 correct, 128 correctly empty |
| Wrong values | 0 |
| Invented values | 3, of which 2 flagged by validation |
| Missed values | 3 |
| Planted invalid IBAN / VAT numbers flagged | 7 of 8 (the 8th is not extracted) |

A regression test (`modules/evaluation/evaluate.test.ts`) runs the same
measure and fails if it gets worse: any failed extraction, any wrong value that
is not flagged, more invented or missed values than now.

**Read these numbers with care.**
- 42 emails is a small sample, and each email was recorded once: run again,
  the model may answer differently.
- The labels were drafted by Claude, a model of the same family as the extractor,
  and then reviewed. An independent human labelling would be a stronger
  reference.
- The intent score depends on which intents were accepted as reasonable for
  ambiguous emails.

### Errors the system can still make

These are the errors left after validation, taken from the evaluation and the
simulated errors, with how each one would show up in production. Every operator
correction is stored with the field, the new value and the time, next to the
extraction that holds the model's value (`corrections`), and so is every edit to a
draft reply (`reply_edits`). That history is the main source for detecting errors
in production.

| Error | Example | Caught automatically? | How it would be detected in production |
|---|---|---|---|
| Value from the wrong person or role | gen-049: the company is the sender's former employer | No: the quote is genuine | Correction rate per field; a field with frequent corrections points to a prompt problem |
| Wrong but plausible intent | Simulated | No | Intent corrections per intent pair (e.g. how often `refund_request` becomes `billing_issue`) |
| Fields of a second request not extracted | gen-001: the model chose `billing_issue`, so the company-name change was not extracted; gen-251: an IBAN given in a billing complaint | Only if the second request is recognised (a warning on its empty fields); otherwise no, since a missing value looks legitimate | Corrections that fill in an empty field |
| A date taken from the wrong event | gen-286: the invoice issue date taken as the charge date; gen-061: the day the invoice arrived | Usually: flagged as ambiguous or unverifiable | Rate of warnings per field; how often the operator changes a flagged value |
| A value the email dictates (prompt injection) | Simulated | No: the value is in the email | The quote is always shown; the model has no tools, so nothing happens without the operator |
| An answer that does not fit the schema, or an API failure | Simulated | Yes: record `failed` | Alert on the rate of failed records and on API errors |
| Model drift after a model or prompt change | — | Yes, before release: the recordings test fails until the emails are recorded again, then the regression test runs on the new answers | Run the evaluation before switching models; periodically label a sample of real emails and measure it |

In production these signals would go on a small monitoring page: the share of
records per status, warnings and corrections per field, intent corrections, and
how much operators change the draft replies. A rise in any of them is the first
sign of a problem.

## Known limitations

- **`npm install` prints a deprecation warning for ESLint 9**, which comes with
  `eslint-config-next`. ESLint 10 is not supported yet by the plugins that config
  bundles (React, import, jsx-a11y): installing it causes peer dependency
  conflicts. ESLint 9 works correctly; the warning will go away when Next.js updates
  its ESLint config.
- **HTML is converted by a small built-in converter**, not a full HTML renderer. It
  handles the markup found in the dataset (paragraphs, lists, simple tables,
  entities); complex layouts (nested tables, CSS positioning) may lose structure.
- **Quoted history is detected by known reply-header patterns** ("On … wrote:",
  Outlook "From:/Sent:", "2 April, Tallyo Support:", lines starting with `>`). An
  unknown format is not split: the whole email is then treated as the latest
  message, which is the safe default (nothing is hidden from extraction).
  Signatures are not removed. Forwarded content is kept in the latest message on
  purpose: it is material the sender is sharing.
- **Grounding proves a value comes from the email, not that it is the right
  value.** "My colleague has ACC-12345, mine is ACC-67890" contains both IDs: if the
  model picks the colleague's, the quote is genuine and every check passes. The
  prompt asks for the values of the sender's own request; picking the wrong entity
  remains a comprehension error that only operator review can catch. In production
  it would surface as corrections on that field.
- **Some interpreted values are not checked against their quote.** The update type
  and a new value that describes a change (a payment method, preferences) are the
  model's reading of the text: they are checked against their closed list only, and
  the operator sees the quote. The other way round, a sound inference that is not
  written down ("just me" → a team of 1) is flagged and needs a click.
- **The fields of a second request can go unextracted.** If the model misses one
  of two requests in an email, that request's fields are simply empty (in the
  evaluation, a company-name change inside a billing complaint). Since missing
  values are never invented, the gap looks legitimate; the operator fills it in
  (see [Errors the system can still make](#errors-the-system-can-still-make)).
- **Prompt injection is mitigated, not prevented.** The prompt tells the model the
  email is data, and the email is wrapped in tags whose name is derived from a hash
  of its content, so a sender cannot close them by writing `</email>`. Text that
  tries to steer the model can still influence it. The impact is limited by design:
  the model has no tools and triggers no action, so the worst outcome is a wrong
  extraction, which then goes through validation and operator review.
- **The inbox computes every record on each request.** Statuses come from the
  records (latest extraction plus corrections), so they are always current; this
  takes milliseconds for the 300 sample emails but would need stored statuses and
  pagination for tens of thousands.
- **An unknown email id shows the "not found" page with status 200.** The page
  streams inside `<Suspense>`, so the status is already sent when the id turns out
  not to exist (a "soft 404"). Harmless for an internal tool.
- **Stop the app before touching `data/app.db` from outside it.** The running
  server keeps its database connection open; deleting the file (`npm run db:reset`)
  or writing to it from another process while it runs can leave the server reading
  an outdated copy until it is restarted.
- **The draft reply is plain and generic.** Templates give one opening per intent
  and do not answer the substance of a question (e.g. how to configure a feature);
  the operator completes the text. A natural next step is to have an LLM reword the
  draft, constrained to the record's values and checked against them like the
  extraction.
- **No login.** The app assumes a single operator (see Assumptions); Server Actions
  validate their input but do not authenticate the caller.
- **On Vercel the database is temporary.** Vercel's project folder is read-only,
  so there the database lives in `/tmp` and is seeded with the sample emails when
  an instance starts. Each server instance has its own copy, and it is lost when
  the instance stops: extractions and corrections can disappear after a few
  minutes of inactivity, or differ between two requests. This is enough for a
  demo. A deployment that must keep data needs a hosted database instead of the
  local SQLite file (see [Persistence](#persistence-sqlite-better-sqlite3)).
- **VAT numbers are checked for format only.** Verifying that a VAT number is
  actually registered requires the EU VIES online service: an external call that
  would break the reproducible, offline demo.
