<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Smart Mail Extractor — agent instructions

## Working agreement

This project is **owned by the developer**: the agent assists, it does not decide.
Ask for confirmation before adding dependencies, changing the architecture, or
running git operations (commit, push, branch). Every piece of code must be easy for
the developer to explain, modify and defend: prefer simple, readable solutions over
clever ones.

## Product specification

**Goal.** Analyze incoming (simulated) emails and turn them into structured records
that an operator can act on.

**Functional requirements**
- Intent classification.
- Field extraction.
- Draft reply generation.
- Manual review and correction by the operator.

**Reliability requirements**
- Validate dates, amounts and required fields.
- Never invent missing data.
- Handle contradictory or incomplete messages.

## Constraints

- **No real credentials or personal data.** All sample emails must be fictional
  (names, addresses, IBANs, order numbers).
- The LLM may be accessed via API or run locally, but there must be a
  **reproducible demo mode** that works without an API key.
- Additional features are welcome only if they do not compromise the robustness,
  simplicity and completeness of the core requirements.
- The repository must include a README (setup, run, assumptions, architectural
  decisions, known limitations), sample data, test instructions and a short demo.

## Quality bar

A reliable AI system is more than a good prompt. Where appropriate, include:
- output schemas and automatic checks;
- thresholds or explicit uncertainty states;
- source traceability (every extracted value points back to the email text);
- tests on edge cases;
- exception handling and fallbacks;
- a human correction path.

Be able to state which errors the system can still make and how they would be
detected in production.

## Engineering guidelines

- Keep these concerns separate: ingestion, LLM extraction, deterministic
  validation, persistence, UI. Validation logic must be testable without an LLM.
- Model output is never trusted: always validate it against a schema and against
  the source text.
- Missing data stays missing (`null` + reason), never estimated.
- Follow the folder structure and dependency rules in the README "Architecture"
  section (domain modules, isolated infrastructure, atomic design for components).
  In particular, `modules/validation` must never import extraction or LLM code.
- Document every non-obvious architectural decision in the README.

## Commit messages

Follow [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/):

```
<type>(<optional scope>): <description>

<optional body: what and why>
```

- Types: `feat`, `fix`, `docs`, `test`, `refactor`, `perf`, `style`, `build`, `ci`,
  `chore`.
- Description in English, imperative mood, lowercase, no trailing period, at most
  72 characters (e.g. `feat(validation): reject dates in the future`).
- Scope is optional; when used, name the area touched (e.g. `extraction`,
  `validation`, `persistence`, `ui`, `readme`).
- Breaking changes: `!` after the type/scope and a `BREAKING CHANGE:` footer.
- One logical change per commit.
