# SPEC — Architecture

## 1. Components

- **Frontend**: single-page app (Vite + React + `@xyflow/react`) served by Netlify. Talks only to `/api/*` through a typed API client.
- **API functions**: Netlify Functions (v2) under `/api/*`.
- **Executor**: one Netlify **background function** that runs a queued run to completion.
- **Netlify AI Gateway**: every model call, from the executor only.
- **Netlify Database**: Postgres storage for workflows, runs and node runs.
- **`shared/`**: pure TypeScript used by both the frontend and the functions.

## 2. Repository layout

```
/
├─ AGENTS.md
├─ README.md                      # written in the final phase
├─ netlify.toml                   # build command, publish dir, SPA redirect, function settings
├─ package.json
├─ tsconfig.json
├─ vite.config.ts
├─ index.html
├─ src/                           # frontend
│  ├─ api/                        # ApiClient interface, HttpApiClient, MockApiClient
│  ├─ features/                   # workflows, editor, runs, provenance
│  ├─ routes/
│  └─ main.tsx
├─ shared/                        # pure TS, no DOM and no Node-only imports
│  ├─ limits.ts
│  ├─ graph.schema.ts
│  ├─ graph.validate.ts
│  ├─ graph.utils.ts
│  ├─ graph.layout.ts
│  ├─ api.types.ts
│  ├─ engine/                     # executeRun, formatting, parseBrief
│  ├─ templates/                  # the three seeded templates (data)
│  └─ __tests__/
├─ netlify/
│  └─ functions/
│     ├─ health.ts
│     ├─ workflows.ts             # GET, POST /api/workflows
│     ├─ workflow.ts              # GET, PUT /api/workflows/:id
│     ├─ workflow-runs.ts         # GET /api/workflows/:id/runs
│     ├─ runs.ts                  # POST /api/runs
│     ├─ run.ts                   # GET /api/runs/:id
│     ├─ admin-seed.ts            # POST /api/admin/seed
│     ├─ execute-run-background.ts
│     └─ lib/                     # db, http, ratelimit, model, auth, ids
├─ <migrations directory>         # location per Netlify Database docs
└─ docs/
```

Handlers may be merged into fewer files if the Netlify docs make that simpler, as long as the paths and methods in `SPEC-API.md` are preserved.

## 3. Frontend/backend contract

- The frontend depends only on `shared/api.types.ts`, `shared/graph.*` and `shared/limits.ts`.
- `src/api/ApiClient` is an interface with two implementations: `HttpApiClient` (real `fetch` to `/api`) and `MockApiClient` (in-memory fixtures and simulated run progress). `VITE_USE_MOCK=true` selects the mock. This allows the frontend to be developed and previewed without any backend (for example in Google AI Studio).
- Routes (path routing; `netlify.toml` must redirect all non-asset paths to `index.html` with status 200):
  - `/` — workflow list
  - `/w/:workflowId` — workflow view/editor and runner
  - `/r/:runId` — run detail

## 4. Run lifecycle

1. Client calls `POST /api/runs`. The handler validates, enforces limits, creates the run and node runs, then triggers the executor and returns `201` with the queued run.
2. **Triggering**: the handler sends an HTTP request to the background function endpoint on the same origin (derive the origin from `new URL(req.url).origin`) with header `x-internal-token`. A background function acknowledges immediately and keeps running; verify the exact route and behavior in the Netlify docs and record them in `docs/NETLIFY-NOTES.md`.
3. The executor claims the run (`queued → running`), executes it per `SPEC-GRAPH-ENGINE.md`, persisting after every node transition.
4. The client polls `GET /api/runs/:id` until terminal.

**Fallback (Plan B)**: if background functions cannot be made to work in the available time, the trigger step may instead `await executeRun(...)` inside the `POST /api/runs` handler provided it completes within the synchronous function timeout (check the docs for the limit) — keep graph depth small and run levels in parallel. The client contract does not change because the client always polls after creating a run. Record the decision in `docs/DECISIONS.md`.

## 5. Environment variables

Set in the Netlify site settings (never in the repository):

| Name | Purpose |
|---|---|
| `ADMIN_TOKEN` | protects `POST /api/admin/seed` |
| `INTERNAL_TOKEN` | protects the executor trigger |
| `CLIENT_HASH_SALT` | salt for hashing client IPs |
| `DAYBREAK_MODEL` | optional, default `claude-haiku-5-5` |
| `DAYBREAK_DISABLE_RUNS` | optional kill switch (`true` disables live runs) |

Do **not** set `ANTHROPIC_API_KEY` or `ANTHROPIC_BASE_URL`; AI Gateway provides them automatically. If the team already has custom values for these names, they override the gateway and must be removed for this site.

Provide `.env.example` listing the variable names without values.

## 6. AI Gateway notes (confirm against current docs)

- It activates only after the project has at least one production deploy; deploy a stub early.
- Free-plan limits are low and shared across the team's projects; hence the concurrency cap, token caps, per-client limits and saved demo runs.
- Local development through the Netlify CLI should expose the gateway environment variables; confirm in the docs.

## 7. Security requirements

- Treat all user text as untrusted. Upstream text is delimited and the system prompts instruct the model to treat it as data (see `SPEC-GRAPH-ENGINE.md` §5).
- Model output is rendered as text or sanitized markdown; raw HTML is never rendered.
- Admin and internal endpoints require their tokens; compare tokens in constant time.
- Edit tokens are random, stored only as SHA-256 hashes, and compared in constant time.
- Parameterized SQL only. Error responses never include stack traces, SQL or environment values.
- Do not log prompts, inputs or outputs. Log one structured line per run event: `runId`, `nodeId`, `status`, `durationMs`, `inputTokens`, `outputTokens`, `errorCode`.

## 8. Build and deploy

- `netlify.toml`: build command `npm run build`, publish directory per the Vite output, SPA redirect rule, and any function configuration the docs require for the background function.
- Deployment is from the Git repository connected to a Netlify site (human step). The final production deploy must happen before the submission deadline and must be the deploy judges see.
- No production deploys after the final submission until Dec 18.
