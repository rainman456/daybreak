# Daybreak

Daybreak is a hosted work tool for teams: you assemble a small workflow graph of **inputs → AI steps → one brief**, run it with one action, and read a team brief in which **every line is traceable** to the nodes that produced it. Workflows, runs and per-node inputs and outputs are stored, so any brief can be reopened, audited and re-run.

A visitor can open a template, inspect its graph and prompts, override input text for a single run, and read the brief with per-segment provenance (which nodes a segment cites, and their full ancestor chain with input/output text). Any finished brief can be forwarded to a Slack or Discord channel through an incoming webhook. Editing a workflow returns an edit token so only its owner can change it, while anyone with the link can view and run it.

## Netlify primitives

- **Netlify AI Gateway** executes every AI step. All model calls happen server-side in the background function `netlify/functions/execute-run-background.ts`, using `@anthropic-ai/sdk` constructed with no arguments (`new Anthropic()`), so the SDK picks up the gateway's `ANTHROPIC_BASE_URL` and `ANTHROPIC_API_KEY` injected by Netlify at runtime. No other AI provider is used and no keys live in the repository.
- **Netlify Database** (Postgres) stores everything: `workflows`, `runs` and `node_runs` (schema in `netlify/database/migrations/0001_initial_schema.sql`). Run detail, run history, per-line provenance and the saved demo runs all read from it.

## Architecture summary

- `src/` - Vite + React + `@xyflow/react` single-page app. It talks only to `/api/*` through the typed `ApiClient` (`HttpApiClient`, or `MockApiClient` when `VITE_USE_MOCK=true`). Routes: `/` (workflow list), `/w/:workflowId` (editor and runner), `/r/:runId` (run detail).
- `shared/` - pure TypeScript used by both the frontend and the functions: graph schema and validation, limits, graph utilities, the execution engine (`shared/engine/`), and the three template definitions (`shared/templates/`).
- `netlify/functions/` - the HTTP API (`/api/workflows`, `/api/workflows/:id`, `/api/workflows/:id/runs`, `/api/runs`, `/api/runs/:id`, `/api/share/webhook`, `/api/admin/seed`, `/api/health`) plus the background executor at `/api/internal/execute-run`, triggered by `POST /api/runs` with an internal token.
- A run is created `queued`, executed asynchronously, and the client polls `GET /api/runs/:id` every 1500 ms (stopping after 180 s).

`docs/` holds the specs, the plan (`docs/PLAN.md`) and the decisions log (`docs/DECISIONS.md`).

## Local setup

Requirements: [bun](https://bun.sh), the Netlify CLI, and a Netlify account logged in and linked to a site (for AI Gateway, Database and functions locally).

```bash
bun install
bun run dev        # netlify dev: Vite on 5173 proxied by the Netlify dev server on 8888
```

Other commands:

```bash
bun run build      # production build to dist/
bun run typecheck  # tsc --noEmit
bun test           # unit and handler tests (bun)
bun run test       # same suite under vitest
```

Database migrations live in `netlify/database/migrations/` and are applied with the Netlify CLI (`netlify database migrations apply`) locally and automatically on deploy.

## Environment variables

Set in the Netlify site settings (names only - never commit values):

| Name | Purpose |
|---|---|
| `ADMIN_TOKEN` | protects `POST /api/admin/seed` |
| `INTERNAL_TOKEN` | protects the executor trigger |
| `CLIENT_HASH_SALT` | salt for hashing client IPs |
| `DAYBREAK_MODEL` | optional model id override |
| `DAYBREAK_DISABLE_RUNS` | optional kill switch (`true` disables live runs) |

Do not set `ANTHROPIC_API_KEY` or `ANTHROPIC_BASE_URL`: AI Gateway provides them at runtime. `.env.example` lists the names for local development.

For frontend-only development without a backend, set `VITE_USE_MOCK=true` to use the in-memory mock client (`src/README.md` documents its mock triggers).

## Seeding

Templates and their saved demo runs are seeded through the admin endpoint, once the site is deployed:

```bash
curl -X POST https://<your-site>.netlify.app/api/admin/seed \
  -H 'content-type: application/json' \
  -H "x-admin-token: $ADMIN_TOKEN" \
  -d '{"templates":true,"runs":true}'
```

- `templates` upserts the three templates by slug; `runs` creates a seed run (`is_seed = true`) for each template that has none and executes it through the normal executor.
- Seed runs bypass rate limits and the runs kill switch.
- The call is idempotent; pass `"refreshRuns":true` to create fresh seed runs.
- Response: `{"upsertedSlugs":[...],"seedRunIds":[...]}`. Runs finish asynchronously; check with `GET /api/workflows/<id>/runs?seed=true&limit=1`.

## Data notice

Inputs and outputs are stored and viewable by anyone who has a link to a run or workflow. Do not enter confidential, personal or sensitive data.
