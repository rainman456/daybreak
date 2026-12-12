# Daybreak Frontend (`src/`)

Portable React + TypeScript + Vite frontend for **Daybreak**. Everything in this folder is self-contained with no AI Studio globals, no backend code, no AI SDKs, and no API keys. All network access goes through the `ApiClient` interface (`src/api/ApiClient.ts`).

## Switching between mock and HTTP clients

`src/api/index.ts` selects the active client from `import.meta.env.VITE_USE_MOCK`:

- **Mock mode** (`MockApiClient`, in-memory data with 200–600 ms simulated latency): active when `VITE_USE_MOCK=true` (also used as the default when `VITE_USE_MOCK` is unset so standalone frontend checkouts run without a server).
- **HTTP mode** (`HttpApiClient`, real `fetch` calls to `/api/*`): active when `VITE_USE_MOCK=false` (or any value other than `"true"`).

If your host repository prefers defaulting to `HttpApiClient` when the variable is unset, change line 6 of `src/api/index.ts` to:

```ts
const useMock = import.meta.env.VITE_USE_MOCK === 'true';
```

### Expected HTTP API contract (`HttpApiClient`)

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

Errors are parsed from `{ error: { code, message, details?, retryAfterSeconds? } }` and thrown as `ApiClientError(status, code, message, { details, retryAfterSeconds })`. For `429` responses, if `error.retryAfterSeconds` is omitted, `HttpApiClient` also reads the `Retry-After` HTTP header (both delta-seconds and HTTP-date formats). Failed `fetch` calls throw `ApiClientError(0, 'NETWORK_ERROR', ...)`.

## Host repository requirements

- **Path-based SPA routing:** serve `index.html` for `/`, `/w/new`, `/w/:workflowId`, and `/r/:runId`.
- **Styling:** Tailwind CSS v4 (loaded via `@import "tailwindcss";` in `src/index.css`). `@xyflow/react/dist/style.css` is imported directly from `src/features/graph/WorkflowCanvas.tsx`.
- **Browser storage keys:** edit tokens are stored in `localStorage` under `daybreak:editTokens:v1` (`Record<workflowId, editToken>`) and owned workflow IDs under `daybreak:ownedWorkflowIds:v1` (`string[]`).

## Required npm dependencies

Runtime packages imported by `src/`:

- `react` (`^19.0.1`)
- `react-dom` (`^19.0.1`)
- `react-router-dom` (`^7.18.7`)
- `@xyflow/react` (`^13.1.0`)
- `lucide-react` (`^0.546.0`)

Build and tooling packages expected in the host Vite project:

- `vite`
- `@vitejs/plugin-react`
- `tailwindcss` and `@tailwindcss/vite`
- `typescript`, `@types/react`, `@types/react-dom`

## Files meant to be replaced by shared code

When moving into a monorepo or full-stack repository with a shared package, swap these three framework-free modules for re-exports from that package:

- `src/types.ts` — domain types (`Graph`, `GraphNode`, `GraphEdge`, `Workflow`, `WorkflowSummary`, `RunDetail`, `RunSummary`, `NodeRun`, `Brief`, `BriefSegment`, `ValidationIssue`, etc.).
- `src/validation.ts` — `validateGraph(graph): ValidationIssue[]` and all graph validation rules.
- `src/graph.ts` — pure DAG helpers (`upstreamOf`, `ancestorsOf`, `topoLevels`, `provenanceChain`).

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
| `SERVER_VALIDATION` | Throws `ApiClientError(400, 'VALIDATION_FAILED', ...)` with a node-scoped `ValidationIssue[]` array in `details` on save or run creation. |
| `MOCK_TIMEOUT` | Keeps a run in `running` indefinitely so the 180-second polling timeout state is reachable. |

Additional reachable states:

- **Saved demo run vs. none available:** trigger `FAIL`, `LIMIT`, or `DISABLED` on a template workflow (e.g. `/w/standup-digest`) to open its saved seed run; trigger the same on a new or copied workflow to see the empty fallback message.
- **Not found:** open `/w/does-not-exist` or `/r/does-not-exist`.
- **Forbidden save (`403`):** modify or remove an owned workflow's token inside `daybreak:editTokens:v1` without reloading, edit the graph, and click **Save** to see the recovery action to save as a new copy.
- **Unavailable stored workflow ID:** save a new workflow, reload the page (resetting the in-memory mock store), and return to `/`.

## Folder structure

```text
src/
├── App.tsx                       # BrowserRouter routes (/, /w/new, /w/:workflowId, /r/:runId, *)
├── main.tsx                      # React root entry point
├── index.css                     # Tailwind CSS v4 import and base font styles
├── types.ts                      # Domain & API contract types (shared-code candidate)
├── graph.ts                      # Pure graph traversal & topo-sort helpers (shared-code candidate)
├── validation.ts                 # validateGraph() returning all issues (shared-code candidate)
├── api/
│   ├── ApiClient.ts              # ApiClient interface and ApiClientError class
│   ├── HttpApiClient.ts          # Real fetch client for /api/*
│   ├── MockApiClient.ts          # In-memory mock implementation (200–600 ms latency)
│   ├── mockGraphUtils.ts         # Auto-layout helper for template graphs
│   ├── mockRunEngine.ts          # Progressive wall-clock run simulation & trigger detection
│   ├── mockTemplates.ts          # Three read-only template workflows and saved demo runs
│   └── index.ts                  # Exports api (chosen via VITE_USE_MOCK) and client types
├── features/
│   ├── editor/
│   │   ├── graphMutations.ts     # Immutable graph edit helpers and connection guards
│   │   └── starterWorkflow.ts    # Minimal valid starter graph for /w/new
│   ├── errors/
│   │   └── errorUtils.ts         # Status/code guards, server validation extractor, error copy
│   ├── graph/
│   │   ├── nodeMeta.ts           # Display metadata per node type
│   │   ├── WorkflowNode.tsx      # Custom @xyflow/react node renderer
│   │   ├── WorkflowCanvas.tsx    # Canvas wrapper (selection, editing, status, provenance)
│   │   └── NodeInspector.tsx     # Side panel for node config, connections, issues, run I/O
│   ├── layout/
│   │   └── AppShell.tsx          # Header, breadcrumb nav, skip link, main container
│   ├── run/
│   │   ├── runStatusMeta.ts      # Labels and styling tokens for run/node statuses
│   │   ├── useWorkflowRunner.ts  # createRun + 1500 ms polling + 180 s timeout hook
│   │   ├── useRunDetail.ts       # /r/:runId loader and non-terminal polling hook
│   │   ├── useRunProvenance.ts   # Computes highlighted nodes and ordered chain for a segment
│   │   ├── RunInputsPanel.tsx    # Per-run input text override drawer
│   │   ├── RunSummaryBar.tsx     # Active run bar, token totals, 429 countdown, error banner
│   │   ├── RunOutcomePanel.tsx   # Brief segments with provenance chain / failed-run breakdown
│   │   ├── RunHistoryPanel.tsx   # Recent runs drawer (limit 20)
│   │   ├── NodeRunSection.tsx    # Selected node run input/output, model, tokens, error detail
│   │   └── SeedRunFallback.tsx   # Fetches and links to the saved demo run (seedOnly: true)
│   ├── storage/
│   │   └── workflowStorage.ts    # localStorage helpers for edit tokens and owned workflow IDs
│   └── workflow/
│       └── SharePanel.tsx        # Shareable link panel with clipboard copy
└── routes/
    ├── WorkflowListRoute.tsx     # / workflow directory (templates + visitor's owned workflows)
    ├── WorkflowRoute.tsx         # /w/new and /w/:workflowId workspace
    ├── RunDetailRoute.tsx        # /r/:runId read-only snapshot, brief, and provenance view
    └── NotFoundRoute.tsx         # Fallback route for unknown paths
```
