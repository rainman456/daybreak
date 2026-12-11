# SPEC — HTTP API

Base path `/api`. JSON in, JSON out, same origin. All handlers are Netlify Functions (v2) with `config.path`. Validate every request body, query and path parameter with zod. Graph payloads are validated with the schemas and `validateGraph` from `shared/`.

## 1. Conventions

**Error envelope** (every non-2xx response):

```ts
interface ApiError {
  error: {
    code: ApiErrorCode;
    message: string;           // human readable, safe to show
    details?: unknown;         // e.g. ValidationIssue[]
    retryAfterSeconds?: number;
  };
}
type ApiErrorCode =
  | 'VALIDATION_ERROR'   // 400
  | 'UNAUTHORIZED'       // 401 (admin and internal endpoints)
  | 'FORBIDDEN'          // 403 (wrong or missing edit token)
  | 'NOT_FOUND'          // 404
  | 'RATE_LIMITED'       // 429 (also sets Retry-After header)
  | 'RUNS_DISABLED'      // 503 (kill switch)
  | 'INTERNAL';          // 500
```

**Types shared with the frontend** (live in `shared/api.types.ts`):

```ts
type RunStatus = 'queued' | 'running' | 'succeeded' | 'failed';
type NodeRunStatus = 'pending' | 'running' | 'succeeded' | 'failed' | 'skipped';

interface WorkflowSummary {
  id: string;
  slug: string | null;
  name: string;
  description: string;
  isTemplate: boolean;
  nodeCount: number;
  updatedAt: string;
}
interface Workflow extends WorkflowSummary {
  graph: Graph;            // see SPEC-GRAPH-ENGINE.md
  createdAt: string;
}

interface NodeRun {
  nodeId: string;
  nodeType: 'input' | 'ai' | 'join' | 'brief';
  label: string;
  status: NodeRunStatus;
  upstreamNodeIds: string[];
  inputText: string | null;
  outputText: string | null;
  model: string | null;
  inputTokens: number;
  outputTokens: number;
  errorCode: string | null;
  errorMessage: string | null;
  startedAt: string | null;
  finishedAt: string | null;
}

interface BriefSegment { text: string; sources: string[] }
interface Brief { segments: BriefSegment[]; provenanceDegraded: boolean }

interface RunSummary {
  id: string;
  workflowId: string;
  status: RunStatus;
  isSeed: boolean;
  createdAt: string;
  finishedAt: string | null;
}
interface RunDetail extends RunSummary {
  startedAt: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  inputTokens: number;
  outputTokens: number;
  graph: Graph;            // the snapshot used by this run
  nodeRuns: NodeRun[];     // ordered by topological level then node id
  brief: Brief | null;
}
```

Run-level and node-level `errorCode` values: `VALIDATION_ERROR`, `UPSTREAM_RATE_LIMITED`, `UPSTREAM_ERROR`, `MODEL_EMPTY_OUTPUT`, `UPSTREAM_FAILED` (skipped node), `TIMEOUT`, `INTERNAL`.

## 2. Workflows

### `GET /api/workflows`
Response 200: `{ workflows: WorkflowSummary[] }` — templates first, then others by `updatedAt` desc, max 50.

### `GET /api/workflows/:idOrSlug`
Response 200: `{ workflow: Workflow }`. 404 if not found.

### `POST /api/workflows`
Body: `{ name: string; description?: string; graph: Graph }`
- Validates graph; 400 with `details: ValidationIssue[]` on failure.
- Rate limit: 10 creations per client per hour → 429.
Response 201: `{ workflow: Workflow; editToken: string }`
- `editToken`: 32 random bytes, base64url. Returned once. Store only its SHA-256 hash.

### `PUT /api/workflows/:id`
Header: `x-edit-token: <token>` (required).
Body: `{ name?: string; description?: string; graph?: Graph }` (at least one field).
- Template workflows are read-only → 403.
- Wrong or missing token → 403 (compare hashes in constant time).
Response 200: `{ workflow: Workflow }`

### `GET /api/workflows/:id/runs?limit=20&seed=false`
- `limit` 1–50, default 20. `seed=true` returns only seed runs (used for the saved-run fallback).
Response 200: `{ runs: RunSummary[] }` — newest first.

## 3. Runs

### `POST /api/runs`
Body: `{ workflowId: string; inputOverrides?: Record<string, string> }`
1. If env `DAYBREAK_DISABLE_RUNS === 'true'` → 503 `RUNS_DISABLED`.
2. Load the workflow (404 if missing). Apply `inputOverrides` with `applyInputOverrides`; validate the resulting graph and total input size (400 on failure).
3. Limits (429 with `Retry-After` and `retryAfterSeconds`):
   - per client: 8 runs per hour (seed runs excluded);
   - global: at most 10 runs in flight (`queued` or `running`, created in the last 10 minutes).
4. Create the run (status `queued`, snapshot = overridden graph) and its `node_runs` (status `pending`).
5. Trigger the background executor (see `SPEC-ARCHITECTURE.md` §4) and return without waiting for completion.

Response 201: `{ run: RunDetail }` (status `queued`).

### `GET /api/runs/:id`
Response 200: `{ run: RunDetail }`. Sets `Cache-Control: no-store`. Applies the lazy 10-minute timeout rule (`SPEC-DATA-MODEL.md` §2).

Client polling contract: poll every 1500 ms until `status` is `succeeded` or `failed`; stop after 180 seconds and show a timeout state while still allowing the visitor to reopen the run link later.

## 4. Internal executor trigger

The background function is not part of the public API. Its HTTP entry point is protected by header `x-internal-token: <INTERNAL_TOKEN>`; missing or wrong → 401. Body: `{ runId: string }`. It claims the run atomically and executes it (see `SPEC-GRAPH-ENGINE.md` §5.4). Calling it for a run that is not `queued` is a no-op.

## 5. Health

### `GET /api/health`
Response 200: `{ ok: true, runsEnabled: boolean }` — no database or model calls.

## 6. Admin

### `POST /api/admin/seed`
Header: `x-admin-token: <ADMIN_TOKEN>` (missing or wrong → 401).
Body: `{ templates: boolean; runs: boolean; refreshRuns?: boolean }`
- `templates`: upsert the three templates from `shared/templates` by slug.
- `runs`: for each template, if it has no seed run (or `refreshRuns` is true), create a run with `is_seed = true` (exempt from per-client and global limits) and execute it through the normal executor. Seed runs ignore `DAYBREAK_DISABLE_RUNS`.
Response 200: `{ upsertedSlugs: string[]; seedRunIds: string[] }`

## 7. Client identity and abuse controls

- `clientHash = sha256(CLIENT_HASH_SALT + context.ip)`; if the IP is unavailable use a fixed bucket `unknown`.
- Also configure Netlify's rate limiting rules on `/api/runs` and `/api/workflows` if the docs show a project-level option (see Netlify docs on rate limiting); app-level limits above are mandatory regardless.
- `CORS`: none required (same origin). Do not add permissive CORS headers.
- Request body size: reject bodies over 100 KB with 400.

## 8. HTTP status summary

| Situation | Status | Code |
|---|---|---|
| Bad body, query or graph | 400 | `VALIDATION_ERROR` |
| Missing/wrong admin or internal token | 401 | `UNAUTHORIZED` |
| Missing/wrong edit token, or editing a template | 403 | `FORBIDDEN` |
| Unknown id/slug | 404 | `NOT_FOUND` |
| Per-client or global limit | 429 | `RATE_LIMITED` |
| Kill switch on | 503 | `RUNS_DISABLED` |
| Anything unexpected | 500 | `INTERNAL` |
