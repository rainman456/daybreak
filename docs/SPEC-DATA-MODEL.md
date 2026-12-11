# SPEC — Data model (Netlify Database / Postgres)

Where migration files live, how they are named and how they are applied locally and in production are defined by the Netlify Database docs. **Read them first and record the findings in `docs/NETLIFY-NOTES.md`; do not guess the layout.** The SQL below is the required schema.

## 1. Migration 1 — initial schema

```sql
create table workflows (
  id uuid primary key default gen_random_uuid(),
  slug text unique,
  name text not null check (char_length(name) between 1 and 80),
  description text not null default '' check (char_length(description) <= 300),
  graph jsonb not null,
  is_template boolean not null default false,
  edit_token_hash text,
  created_by_client_hash text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index workflows_list_idx on workflows (is_template desc, updated_at desc);
create index workflows_client_idx on workflows (created_by_client_hash, created_at desc);

create table runs (
  id uuid primary key default gen_random_uuid(),
  workflow_id uuid not null references workflows(id) on delete cascade,
  status text not null check (status in ('queued','running','succeeded','failed')),
  is_seed boolean not null default false,
  graph_snapshot jsonb not null,
  client_hash text,
  error_code text,
  error_message text,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);
create index runs_workflow_idx on runs (workflow_id, created_at desc);
create index runs_client_idx on runs (client_hash, created_at desc);
create index runs_status_idx on runs (status, created_at desc);

create table node_runs (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references runs(id) on delete cascade,
  node_id text not null,
  node_type text not null check (node_type in ('input','ai','join','brief')),
  label text not null,
  status text not null check (status in ('pending','running','succeeded','failed','skipped')),
  upstream_node_ids text[] not null default '{}',
  input_text text,
  output_text text,
  output_json jsonb,
  model text,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  error_code text,
  error_message text,
  started_at timestamptz,
  finished_at timestamptz,
  unique (run_id, node_id)
);
create index node_runs_run_idx on node_runs (run_id);
```

If the Netlify Database docs say an extension or function used above (for example `gen_random_uuid()`) needs different syntax, follow the docs and note it in `docs/DECISIONS.md`.

## 2. Semantics

**workflows**
- `slug` is set only for templates (`standup-digest`, `inbox-triage`, `meeting-actions`); null for visitor workflows.
- `graph` always passes `validateGraph` with zero issues.
- `edit_token_hash` is the SHA-256 hex of the edit token; the raw token is returned once on creation and never stored. Templates have null (read-only).
- `created_by_client_hash` = SHA-256 of `CLIENT_HASH_SALT + client IP`. The raw IP is never stored.

**runs**
- `graph_snapshot` is the graph at run creation with input overrides applied. Later edits to the workflow never change it.
- `status` transitions only forward: `queued → running → succeeded | failed`.
- `is_seed = true` marks saved demo runs created by the admin seed endpoint. Seed runs are exempt from per-client limits and are never deleted.
- A run in `queued` or `running` older than 10 minutes is treated as failed with `error_code = 'TIMEOUT'`. This is applied lazily on read (`GET /api/runs/:id`) and when counting in-flight runs for the global limit; it may also be persisted at that moment.

**node_runs**
- One row per node per run, created (status `pending`) before execution starts, so polling shows the whole graph immediately.
- `upstream_node_ids` is stored sorted ascending.
- `output_json` is used only by the `brief` node (see `SPEC-GRAPH-ENGINE.md` §7).

## 3. Required queries (all parameterized)

1. **List workflows**: templates first, then others by `updated_at desc`, limit 50; include node count derived from `graph`.
2. **Get workflow** by uuid or slug.
3. **Create workflow** with edit token hash and client hash.
4. **Update workflow** where `id = $1 and edit_token_hash = $2`; set `updated_at = now()`.
5. **Count recent workflow creates** by `created_by_client_hash` in the last hour.
6. **Create run** with its `node_runs` in one transaction (or the closest equivalent the Database client supports).
7. **Count recent runs** by `client_hash` in the last hour (excluding `is_seed`).
8. **Count in-flight runs**: `status in ('queued','running')` and `created_at > now() - interval '10 minutes'`.
9. **Claim run**: `update runs set status = 'running', started_at = now() where id = $1 and status = 'queued' returning *` (zero rows means do not execute).
10. **Update node run** by `(run_id, node_id)`.
11. **Finish run** with status, token totals, error fields, `finished_at`.
12. **Get run detail**: run row plus all node runs ordered by creation.
13. **List runs for workflow**: latest N, optionally only `is_seed = true`.

## 4. Seeding

Seeding is done by the token-protected admin endpoint described in `SPEC-API.md` (§6), not by a local script:
- Templates are upserted by `slug` (insert or update `name`, `description`, `graph`).
- Seed runs are created for each template with `is_seed = true`, and executed through the normal executor.
- Seeding is idempotent: re-running upserts templates and adds a new seed run per template only if the caller passes `refreshRuns: true`.

## 5. Data handling notes

- Inputs and outputs are visible to anyone with a run or workflow link. The product shows a notice to visitors (PRD FR-7).
- No personal data fields exist in the schema beyond the salted client hash.
- No retention job is required for the hackathon.
