# Daybreak Frontend (`src/`)

React + TypeScript + Vite frontend for **Daybreak**. All network access goes through the `ApiClient` interface (`src/api/ApiClient.ts`); the frontend never calls a model directly.

## Switching between mock and HTTP clients

`src/api/index.ts` selects the active client from `import.meta.env.VITE_USE_MOCK`:

- **HTTP mode** (`HttpApiClient`, real `fetch` calls to `/api/*`): the default, used whenever `VITE_USE_MOCK` is unset or not `"true"`.
- **Mock mode** (`MockApiClient`, in-memory data with 200–600 ms simulated latency): active with `VITE_USE_MOCK=true`, for previewing the UI without a backend.

### HTTP API contract (`HttpApiClient`)

`HttpApiClient` sends `Accept: application/json` (and `Content-Type: application/json` for requests with a body) to same-origin `/api/*` endpoints (pass an optional `baseUrl` to `new HttpApiClient(baseUrl)` to target another origin or prefix):

| Method | Request | Expected response |
| --- | --- | --- |
| `listWorkflows()` | `GET /api/workflows` | `{ workflows: WorkflowSummary[] }` |
| `getWorkflow(idOrSlug)` | `GET /api/workflows/:idOrSlug` | `{ workflow: Workflow }` |
| `createWorkflow(input)` | `POST /api/workflows` with `{ name, description?, graph }` | `201` `{ workflow: Workflow, editToken: string }` |
| `updateWorkflow(id, editToken, patch)` | `PUT /api/workflows/:id` with header `x-edit-token` and body `{ name?, description?, graph? }` | `{ workflow: Workflow }` |
| `listRuns(workflowId, opts?)` | `GET /api/workflows/:id/runs?limit=20&seed=false` | `{ runs: RunSummary[] }` |
| `createRun(input)` | `POST /api/runs` with `{ workflowId, inputOverrides? }` | `201` `{ run: RunDetail }` |
| `getRun(id)` | `GET /api/runs/:id` | `{ run: RunDetail }` |
| `shareViaWebhook(input)` | `POST /api/share/webhook` with `{ webhookUrl, text }` | `{ ok: true }` (Slack/Discord incoming webhooks only) |

Errors are parsed from `{ error: { code, message, details?, retryAfterSeconds? } }` and thrown as `ApiClientError(status, code, message, { details, retryAfterSeconds })`. For `429` responses, if `error.retryAfterSeconds` is omitted, `HttpApiClient` also reads the `Retry-After` HTTP header (delta-seconds and HTTP-date formats). Failed `fetch` calls throw `ApiClientError(0, 'NETWORK_ERROR', ...)`.

## Wiring notes

- **Validation**: `src/validation.ts` re-exports `validateGraph` from `shared/graph.validate.ts`, so the editor, the API and the executor enforce the same rules.
- **Polling contract**: `useWorkflowRunner` and `useRunDetail` poll `GET /api/runs/:id` every 1500 ms (`POLL_INTERVAL_MS`) and stop after 180 s (`POLL_TIMEOUT_MS`), showing a timeout state that still links to the run.
- **Browser storage** (convenience only, never a source of truth): edit tokens under `daybreak:editTokens:v1` (`Record<workflowId, editToken>`), the visitor's own workflow ids under `daybreak:ownedWorkflowIds:v1` (`string[]`) and the Slack/Discord webhook URL under `daybreak:shareWebhookUrl:v1`, see `src/features/storage/workflowStorage.ts`. The first-visit hint dismissal is `daybreak:onboardingDismissed:v1`.
- **My workflows**: `WorkflowListRoute` splits the list into templates, the visitor's own workflows (ids from storage) and other shared workflows.

## Shared code

These modules are thin re-exports so every consumer imports one source of truth:

- `src/types.ts` - domain types from `shared/api.types.ts`, `shared/graph.schema.ts` and `shared/graph.validate.ts`.
- `src/validation.ts` - `validateGraph` from `shared/graph.validate.ts`.
- `src/graph.ts` - pure DAG helpers (`upstreamOf`, `ancestorsOf`, `topoLevels`, `provenanceChain`, `applyInputOverrides`) from `shared/graph.utils.ts`.

## Mock triggers (`MockApiClient`)

Place any of these uppercase keywords inside an input node's text (either when editing an owned workflow or via **Run inputs** on a read-only template):

| Keyword | Effect |
| --- | --- |
| `FAIL` | Fails the first AI node in topological order (`UPSTREAM_ERROR`), skips downstream nodes (`UPSTREAM_FAILED`), finishes with `status: 'failed'` and `brief: null`, and queries the workflow's saved demo run. |
| `LIMIT` | Rejects `createRun` with `429 RATE_LIMITED` (`retryAfterSeconds: 30`), renders a live countdown and retry clock time, and queries the saved demo run. |
| `DISABLED` | Rejects `createRun` with `503 RUNS_DISABLED` and queries the saved demo run. |
| `DEGRADE` | Completes with `brief.provenanceDegraded: true`, showing an approximate-attribution notice on the brief. |
| `EMPTY_BRIEF` | Completes with `brief.segments: []`, showing the empty brief state. |
| `NETWORK` | Throws `ApiClientError(0, 'NETWORK_ERROR', ...)` on save or run creation. |
| `SERVER_VALIDATION` | Throws `ApiClientError(400, 'VALIDATION_ERROR', ...)` with a node-scoped `ValidationIssue[]` array in `details` on save or run creation. |
| `MOCK_TIMEOUT` | Keeps a run in `running` indefinitely so the 180-second polling timeout state is reachable. |

Additional reachable states:

- **Saved demo run vs. none available:** trigger `FAIL`, `LIMIT`, or `DISABLED` on a template workflow (e.g. `/w/standup-digest`) to open its saved seed run; trigger the same on a new or copied workflow to see the empty fallback message.
- **Not found:** open `/w/does-not-exist` or `/r/does-not-exist`.
- **Forbidden save (`403`):** modify or remove an owned workflow's token inside `daybreak:editTokens:v1` without reloading, edit the graph, and click **Save** to see the recovery action to save as a new copy.
- **Unavailable stored workflow ID:** save a new workflow, reload the page (resetting the in-memory mock store), and return to `/`.

## Required npm dependencies

Runtime packages imported by `src/`: `react`, `react-dom`, `react-router-dom`, `@xyflow/react`, `lucide-react`.
Build tooling: `vite`, `@vitejs/plugin-react`, `tailwindcss`, `@tailwindcss/vite`, `typescript`, `@types/react`, `@types/react-dom`.

## Folder structure

```text
src/
├── App.tsx                       # BrowserRouter routes (/, /w/new, /w/:workflowId, /r/:runId, *)
├── main.tsx                      # React root entry point
├── index.css                     # Tailwind CSS v4 import and theme tokens
├── types.ts                      # Re-exports shared domain types
├── graph.ts                      # Re-exports shared graph helpers
├── validation.ts                 # Re-exports shared validateGraph()
├── api/
│   ├── ApiClient.ts              # ApiClient interface and ApiClientError class
│   ├── HttpApiClient.ts          # Real fetch client for /api/*
│   ├── MockApiClient.ts          # In-memory mock implementation (200–600 ms latency)
│   ├── mockGraphUtils.ts         # Layout and mock-only graph helpers
│   ├── mockRunEngine.ts          # Progressive wall-clock run simulation & trigger detection
│   ├── mockTemplates.ts          # Three read-only template workflows and saved demo runs
│   └── index.ts                  # Exports api (chosen via VITE_USE_MOCK) and client types
├── features/
│   ├── editor/                   # Immutable graph edit helpers, starter graph
│   ├── errors/                   # Status/code guards, server validation extractor, error copy
│   ├── graph/                    # Canvas, node renderer, inspector, node metadata
│   ├── layout/                   # AppShell, BrandMark
│   ├── run/                      # Runner/polling hooks, run panels, provenance, seed fallback
│   ├── storage/                  # localStorage helpers for edit tokens and owned ids
│   └── workflow/                 # SharePanel
└── routes/
    ├── WorkflowListRoute.tsx     # / workflow directory (templates + visitor's owned workflows)
    ├── WorkflowRoute.tsx         # /w/new and /w/:workflowId workspace
    ├── RunDetailRoute.tsx        # /r/:runId read-only snapshot, brief, and provenance view
    └── NotFoundRoute.tsx         # Fallback route for unknown paths
```
