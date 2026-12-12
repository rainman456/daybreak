import { getDatabase } from "@netlify/database";
import type { Graph, NodeType } from "../../../shared/graph.schema";
import type { Brief } from "../../../shared/api.types";

export type RunStatus = "queued" | "running" | "succeeded" | "failed";
export type NodeRunStatus = "pending" | "running" | "succeeded" | "failed" | "skipped";

export interface WorkflowRow {
  id: string;
  slug: string | null;
  name: string;
  description: string;
  graph: Graph;
  isTemplate: boolean;
  editTokenHash: string | null;
  createdByClientHash: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RunRow {
  id: string;
  workflowId: string;
  status: RunStatus;
  isSeed: boolean;
  graphSnapshot: Graph;
  clientHash: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  inputTokens: number;
  outputTokens: number;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface NodeRunRow {
  nodeId: string;
  nodeType: NodeType;
  label: string;
  status: NodeRunStatus;
  upstreamNodeIds: string[];
  inputText: string | null;
  outputText: string | null;
  outputJson: Brief | null;
  model: string | null;
  inputTokens: number;
  outputTokens: number;
  errorCode: string | null;
  errorMessage: string | null;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface RunDetailRow extends RunRow {
  nodeRuns: NodeRunRow[];
}

export interface CountWindow {
  count: number;
  oldestCreatedAt: string | null;
}

export interface NodeRunInitRow {
  nodeId: string;
  nodeType: NodeType;
  label: string;
  upstreamNodeIds: string[];
}

export interface NodeRunPatch {
  status: "running" | "succeeded" | "failed" | "skipped";
  inputText?: string | null;
  outputText?: string | null;
  outputJson?: Brief | null;
  model?: string | null;
  inputTokens?: number;
  outputTokens?: number;
  errorCode?: string | null;
  errorMessage?: string | null;
  startedAt?: string | null;
  finishedAt?: string | null;
}

export interface RunFinishPatch {
  status: "succeeded" | "failed";
  inputTokens: number;
  outputTokens: number;
  errorCode: string | null;
  errorMessage: string | null;
  finishedAt: string;
}

export interface CreateRunInput {
  workflowId: string;
  graphSnapshot: Graph;
  clientHash: string | null;
  isSeed?: boolean;
  nodeRuns: { nodeId: string; nodeType: NodeType; label: string; upstreamNodeIds: string[] }[];
}

export interface UpsertTemplateInput {
  slug: string;
  name: string;
  description: string;
  graph: Graph;
}

export interface DaybreakDb {
  listWorkflows(): Promise<WorkflowRow[]>;
  getWorkflow(idOrSlug: string): Promise<WorkflowRow | null>;
  createWorkflow(input: {
    name: string;
    description: string;
    graph: Graph;
    editTokenHash: string;
    createdByClientHash: string;
  }): Promise<WorkflowRow>;
  updateWorkflow(input: {
    id: string;
    editTokenHash: string;
    name?: string;
    description?: string;
    graph?: Graph;
  }): Promise<WorkflowRow | null>;
  upsertTemplate(input: UpsertTemplateInput): Promise<WorkflowRow>;
  countRecentWorkflowCreates(clientHash: string, since: string): Promise<CountWindow>;
  createRun(input: CreateRunInput): Promise<RunDetailRow>;
  hasSeedRun(workflowId: string): Promise<boolean>;
  countRecentRuns(clientHash: string, since: string): Promise<CountWindow>;
  countInFlightRuns(since: string): Promise<number>;
  getRunDetail(runId: string): Promise<RunDetailRow | null>;
  listRunsForWorkflow(workflowId: string, limit: number, seedOnly: boolean | null): Promise<RunRow[]>;
  claimRun(runId: string, startedAt: string): Promise<boolean>;
  insertNodeRuns(runId: string, nodeRuns: NodeRunInitRow[]): Promise<void>;
  updateNodeRun(runId: string, nodeId: string, patch: NodeRunPatch): Promise<void>;
  finishRun(runId: string, finish: RunFinishPatch): Promise<void>;
  markRunTimedOut(runId: string, finishedAt: string): Promise<boolean>;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function toIsoOrNull(value: Date | string | null): string | null {
  return value === null ? null : toIso(value);
}

interface WorkflowRecord {
  id: string;
  slug: string | null;
  name: string;
  description: string;
  graph: Graph;
  is_template: boolean;
  edit_token_hash: string | null;
  created_by_client_hash: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

interface RunRecord {
  id: string;
  workflow_id: string;
  status: RunStatus;
  is_seed: boolean;
  graph_snapshot: Graph;
  client_hash: string | null;
  error_code: string | null;
  error_message: string | null;
  input_tokens: number;
  output_tokens: number;
  created_at: Date | string;
  started_at: Date | string | null;
  finished_at: Date | string | null;
}

interface NodeRunRecord {
  node_id: string;
  node_type: NodeType;
  label: string;
  status: NodeRunStatus;
  upstream_node_ids: string[];
  input_text: string | null;
  output_text: string | null;
  output_json: Brief | null;
  model: string | null;
  input_tokens: number;
  output_tokens: number;
  error_code: string | null;
  error_message: string | null;
  started_at: Date | string | null;
  finished_at: Date | string | null;
}

interface CountRecord {
  count: number;
  oldest: Date | string | null;
}

function mapWorkflow(row: WorkflowRecord): WorkflowRow {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    graph: row.graph,
    isTemplate: row.is_template,
    editTokenHash: row.edit_token_hash,
    createdByClientHash: row.created_by_client_hash,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

function mapRun(row: RunRecord): RunRow {
  return {
    id: row.id,
    workflowId: row.workflow_id,
    status: row.status,
    isSeed: row.is_seed,
    graphSnapshot: row.graph_snapshot,
    clientHash: row.client_hash,
    errorCode: row.error_code,
    errorMessage: row.error_message,
    inputTokens: row.input_tokens,
    outputTokens: row.output_tokens,
    createdAt: toIso(row.created_at),
    startedAt: toIsoOrNull(row.started_at),
    finishedAt: toIsoOrNull(row.finished_at),
  };
}

function mapNodeRun(row: NodeRunRecord): NodeRunRow {
  return {
    nodeId: row.node_id,
    nodeType: row.node_type,
    label: row.label,
    status: row.status,
    upstreamNodeIds: row.upstream_node_ids,
    inputText: row.input_text,
    outputText: row.output_text,
    outputJson: row.output_json,
    model: row.model,
    inputTokens: row.input_tokens,
    outputTokens: row.output_tokens,
    errorCode: row.error_code,
    errorMessage: row.error_message,
    startedAt: toIsoOrNull(row.started_at),
    finishedAt: toIsoOrNull(row.finished_at),
  };
}

function mapCount(row: CountRecord | undefined): CountWindow {
  return {
    count: row?.count ?? 0,
    oldestCreatedAt: row?.oldest ? toIso(row.oldest) : null,
  };
}

export function getDaybreakDb(): DaybreakDb {
  const database = getDatabase();

  async function getRunDetail(runId: string): Promise<RunDetailRow | null> {
    const runs = await database.sql<RunRecord>`select * from runs where id = ${runId}::uuid`;
    const run = runs[0];
    if (!run) return null;
    const nodeRuns = await database.sql<NodeRunRecord>`
      select * from node_runs where run_id = ${runId}::uuid order by node_id
    `;
    return { ...mapRun(run), nodeRuns: nodeRuns.map(mapNodeRun) };
  }

  return {
    async listWorkflows() {
      const rows = await database.sql<WorkflowRecord>`
        select * from workflows order by is_template desc, updated_at desc limit 50
      `;
      return rows.map(mapWorkflow);
    },

    async getWorkflow(idOrSlug) {
      const rows = UUID_PATTERN.test(idOrSlug)
        ? await database.sql<WorkflowRecord>`
            select * from workflows where id = ${idOrSlug}::uuid or slug = ${idOrSlug} limit 1
          `
        : await database.sql<WorkflowRecord>`
            select * from workflows where slug = ${idOrSlug} limit 1
          `;
      return rows[0] ? mapWorkflow(rows[0]) : null;
    },

    async createWorkflow({ name, description, graph, editTokenHash, createdByClientHash }) {
      const rows = await database.sql<WorkflowRecord>`
        insert into workflows (name, description, graph, edit_token_hash, created_by_client_hash)
        values (${name}, ${description}, ${JSON.stringify(graph)}::jsonb, ${editTokenHash}, ${createdByClientHash})
        returning *
      `;
      return mapWorkflow(rows[0]);
    },

    async updateWorkflow({ id, editTokenHash, name, description, graph }) {
      const graphJson = graph === undefined ? null : JSON.stringify(graph);
      const rows = await database.sql<WorkflowRecord>`
        update workflows
        set name = coalesce(${name ?? null}, name),
            description = coalesce(${description ?? null}, description),
            graph = coalesce(${graphJson}::jsonb, graph),
            updated_at = now()
        where id = ${id}::uuid and edit_token_hash = ${editTokenHash}
        returning *
      `;
      return rows[0] ? mapWorkflow(rows[0]) : null;
    },

    async upsertTemplate({ slug, name, description, graph }) {
      const rows = await database.sql<WorkflowRecord>`
        insert into workflows (slug, name, description, graph, is_template)
        values (${slug}, ${name}, ${description}, ${JSON.stringify(graph)}::jsonb, true)
        on conflict (slug) do update
          set name = excluded.name,
              description = excluded.description,
              graph = excluded.graph,
              is_template = true,
              updated_at = now()
        returning *
      `;
      return mapWorkflow(rows[0]);
    },

    async countRecentWorkflowCreates(clientHash, since) {
      const rows = await database.sql<CountRecord>`
        select count(*)::int as count, min(created_at) as oldest
        from workflows
        where created_by_client_hash = ${clientHash} and created_at > ${since}::timestamptz
      `;
      return mapCount(rows[0]);
    },

    async createRun({ workflowId, graphSnapshot, clientHash, isSeed, nodeRuns }) {
      // The Database client exposes a pg-compatible pool; the pg and Neon pool
      // union does not narrow to one client type, hence the structural cast.
      const tx = (await database.pool.connect()) as unknown as {
        query: (text: string, values?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;
        release: () => void;
      };
      try {
        await tx.query("begin");
        const inserted = await tx.query(
          `insert into runs (workflow_id, status, is_seed, graph_snapshot, client_hash)
           values ($1::uuid, 'queued', $4, $2::jsonb, $3)
           returning id`,
          [workflowId, JSON.stringify(graphSnapshot), clientHash, isSeed ?? false],
        );
        const runId = inserted.rows[0]?.id as string;
        for (const node of nodeRuns) {
          await tx.query(
            `insert into node_runs (run_id, node_id, node_type, label, status, upstream_node_ids)
             values ($1::uuid, $2, $3, $4, 'pending', $5)`,
            [runId, node.nodeId, node.nodeType, node.label, node.upstreamNodeIds],
          );
        }
        await tx.query("commit");
        const detail = await getRunDetail(runId);
        if (!detail) throw new Error("Created run could not be read back.");
        return detail;
      } catch (error) {
        await tx.query("rollback");
        throw error;
      } finally {
        tx.release();
      }
    },

    async countRecentRuns(clientHash, since) {
      const rows = await database.sql<CountRecord>`
        select count(*)::int as count, min(created_at) as oldest
        from runs
        where client_hash = ${clientHash} and is_seed = false and created_at > ${since}::timestamptz
      `;
      return mapCount(rows[0]);
    },

    async hasSeedRun(workflowId) {
      const rows = await database.sql<{ has_seed: boolean }>`
        select exists(
          select 1 from runs where workflow_id = ${workflowId}::uuid and is_seed = true
        ) as has_seed
      `;
      return rows[0]?.has_seed ?? false;
    },

    async countInFlightRuns(since) {
      const rows = await database.sql<{ count: number }>`
        select count(*)::int as count
        from runs
        where status in ('queued', 'running') and created_at > ${since}::timestamptz
      `;
      return rows[0]?.count ?? 0;
    },

    getRunDetail,

    async listRunsForWorkflow(workflowId, limit, seedOnly) {
      const rows =
        seedOnly === true
          ? await database.sql<RunRecord>`
              select * from runs where workflow_id = ${workflowId}::uuid and is_seed = true
              order by created_at desc limit ${limit}
            `
          : seedOnly === false
            ? await database.sql<RunRecord>`
                select * from runs where workflow_id = ${workflowId}::uuid and is_seed = false
                order by created_at desc limit ${limit}
              `
            : await database.sql<RunRecord>`
                select * from runs where workflow_id = ${workflowId}::uuid
                order by created_at desc limit ${limit}
              `;
      return rows.map(mapRun);
    },

    async claimRun(runId, startedAt) {
      const rows = await database.sql<{ id: string }>`
        update runs set status = 'running', started_at = ${startedAt}::timestamptz
        where id = ${runId}::uuid and status = 'queued'
        returning id
      `;
      return rows.length > 0;
    },

    async insertNodeRuns(runId, nodeRuns) {
      for (const node of nodeRuns) {
        await database.sql`
          insert into node_runs (run_id, node_id, node_type, label, status, upstream_node_ids)
          values (${runId}::uuid, ${node.nodeId}, ${node.nodeType}, ${node.label}, 'pending', ${node.upstreamNodeIds})
          on conflict (run_id, node_id) do nothing
        `;
      }
    },

    async updateNodeRun(runId, nodeId, patch) {
      const outputJson = patch.outputJson === undefined || patch.outputJson === null
        ? null
        : JSON.stringify(patch.outputJson);
      await database.sql`
        update node_runs set
          status = ${patch.status},
          input_text = coalesce(${patch.inputText ?? null}, input_text),
          output_text = coalesce(${patch.outputText ?? null}, output_text),
          output_json = coalesce(${outputJson}::jsonb, output_json),
          model = coalesce(${patch.model ?? null}, model),
          input_tokens = coalesce(${patch.inputTokens ?? null}, input_tokens),
          output_tokens = coalesce(${patch.outputTokens ?? null}, output_tokens),
          error_code = coalesce(${patch.errorCode ?? null}, error_code),
          error_message = coalesce(${patch.errorMessage ?? null}, error_message),
          started_at = coalesce(${patch.startedAt ?? null}::timestamptz, started_at),
          finished_at = coalesce(${patch.finishedAt ?? null}::timestamptz, finished_at)
        where run_id = ${runId}::uuid and node_id = ${nodeId}
      `;
    },

    async finishRun(runId, finish) {
      await database.sql`
        update runs set
          status = ${finish.status},
          input_tokens = ${finish.inputTokens},
          output_tokens = ${finish.outputTokens},
          error_code = ${finish.errorCode},
          error_message = ${finish.errorMessage},
          finished_at = ${finish.finishedAt}::timestamptz
        where id = ${runId}::uuid
      `;
    },

    async markRunTimedOut(runId, finishedAt) {
      const rows = await database.sql<{ id: string }>`
        update runs set
          status = 'failed',
          error_code = 'TIMEOUT',
          error_message = 'Run exceeded the 10 minute limit.',
          finished_at = ${finishedAt}::timestamptz
        where id = ${runId}::uuid and status in ('queued', 'running')
        returning id
      `;
      return rows.length > 0;
    },
  };
}
