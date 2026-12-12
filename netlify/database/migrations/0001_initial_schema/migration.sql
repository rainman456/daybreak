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
