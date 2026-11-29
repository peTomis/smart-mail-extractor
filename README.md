# Smart Mail Extractor

Analyzes simulated emails and turns them into structured records an operator can
act on: intent classification, field extraction, draft reply and manual review.

> Status: initial scaffold (Next.js). Features are in development.

## Requirements

- Node.js 20 or later
- npm

## Setup and run

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm run start` | Start the production build |
| `npm run lint` | Lint |

## Stack

- [Next.js](https://nextjs.org) (App Router, TypeScript)
- Tailwind CSS

## Assumptions

_TBD._

## Architectural decisions

- `AGENTS.md` starts with a block managed by Next.js (`nextjs-agent-rules`):
  `next dev` re-adds it whenever an AI coding agent is detected. It is kept as is.

_More to come._

## Tests

_TBD._

## Known limitations

_TBD._
