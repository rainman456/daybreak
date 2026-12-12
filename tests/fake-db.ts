import type {
  CountWindow,
  CreateRunInput,
  DaybreakDb,
  RunDetailRow,
  WorkflowRow,
} from "../netlify/functions/lib/db";
import type { Graph } from "../shared/graph.schema";

export interface FakeDb {
  db: DaybreakDb;
  workflows: WorkflowRow[];
  runs: RunDetailRow[];
}

export function minimalGraph(): Graph {
  return {
    version: 1,
    nodes: [
      { id: "in1", type: "input", position: { x: 0, y: 0 }, data: { label: "Input", text: "hello" } },
      { id: "ai1", type: "ai", position: { x: 0, y: 0 }, data: { label: "AI", prompt: "Do it" } },
      { id: "brief1", type: "brief", position: { x: 0, y: 0 }, data: { label: "Brief", prompt: "Summarize" } },
    ],
    edges: [
      { id: "e1", source: "in1", target: "ai1" },
      { id: "e2", source: "ai1", target: "brief1" },
    ],
  };
}

export function makeWorkflowRow(overrides: Partial<WorkflowRow> = {}): WorkflowRow {
  const timestamp = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    slug: null,
    name: "Workflow",
    description: "",
    graph: minimalGraph(),
    isTemplate: false,
    editTokenHash: null,
    createdByClientHash: null,
    createdAt: timestamp,
    updatedAt: timestamp,
    ...overrides,
  };
}

export function makeRunDetailRow(overrides: Partial<RunDetailRow> = {}): RunDetailRow {
  const timestamp = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    workflowId: crypto.randomUUID(),
    status: "succeeded",
    isSeed: false,
    graphSnapshot: minimalGraph(),
    clientHash: null,
    errorCode: null,
    errorMessage: null,
    inputTokens: 0,
    outputTokens: 0,
    createdAt: timestamp,
    startedAt: timestamp,
    finishedAt: timestamp,
    nodeRuns: [],
    ...overrides,
  };
}

export function createFakeDb(options: { now: () => Date }): FakeDb {
  let counter = 0;
  const nextId = () => `00000000-0000-4000-8000-${String(++counter).padStart(12, "0")}`;
  const workflows: WorkflowRow[] = [];
  const runs: RunDetailRow[] = [];
  const nowIso = () => options.now().toISOString();

  function windowOf(items: { createdAt: string }[]): CountWindow {
    const sorted = items.map((item) => item.createdAt).sort();
    return { count: items.length, oldestCreatedAt: sorted[0] ?? null };
  }

  const db: DaybreakDb = {
    async listWorkflows() {
      return [...workflows]
        .sort(
          (a, b) =>
            Number(b.isTemplate) - Number(a.isTemplate) || b.updatedAt.localeCompare(a.updatedAt),
        )
        .slice(0, 50);
    },
    async getWorkflow(idOrSlug) {
      return workflows.find((row) => row.id === idOrSlug || row.slug === idOrSlug) ?? null;
    },
    async createWorkflow(input) {
      const row = makeWorkflowRow({
        id: nextId(),
        name: input.name,
        description: input.description,
        graph: input.graph,
        editTokenHash: input.editTokenHash,
        createdByClientHash: input.createdByClientHash,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      });
      workflows.push(row);
      return row;
    },
    async updateWorkflow(input) {
      const row = workflows.find(
        (candidate) => candidate.id === input.id && candidate.editTokenHash === input.editTokenHash,
      );
      if (!row) return null;
      if (input.name !== undefined) row.name = input.name;
      if (input.description !== undefined) row.description = input.description;
      if (input.graph !== undefined) row.graph = input.graph;
      row.updatedAt = nowIso();
      return row;
    },
    async countRecentWorkflowCreates(clientHash, since) {
      return windowOf(
        workflows.filter(
          (row) => row.createdByClientHash === clientHash && row.createdAt > since,
        ),
      );
    },
    async upsertTemplate(input) {
      const existing = workflows.find((row) => row.slug === input.slug);
      if (existing) {
        existing.name = input.name;
        existing.description = input.description;
        existing.graph = input.graph;
        existing.isTemplate = true;
        existing.updatedAt = nowIso();
        return existing;
      }
      const row = makeWorkflowRow({
        id: nextId(),
        slug: input.slug,
        name: input.name,
        description: input.description,
        graph: input.graph,
        isTemplate: true,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      });
      workflows.push(row);
      return row;
    },
    async createRun(input: CreateRunInput) {
      const run: RunDetailRow = {
        id: nextId(),
        workflowId: input.workflowId,
        status: "queued",
        isSeed: input.isSeed ?? false,
        graphSnapshot: input.graphSnapshot,
        clientHash: input.clientHash,
        errorCode: null,
        errorMessage: null,
        inputTokens: 0,
        outputTokens: 0,
        createdAt: nowIso(),
        startedAt: null,
        finishedAt: null,
        nodeRuns: input.nodeRuns.map((node) => ({
          nodeId: node.nodeId,
          nodeType: node.nodeType,
          label: node.label,
          status: "pending",
          upstreamNodeIds: node.upstreamNodeIds,
          inputText: null,
          outputText: null,
          outputJson: null,
          model: null,
          inputTokens: 0,
          outputTokens: 0,
          errorCode: null,
          errorMessage: null,
          startedAt: null,
          finishedAt: null,
        })),
      };
      runs.push(run);
      return run;
    },
    async countRecentRuns(clientHash, since) {
      return windowOf(
        runs.filter((row) => row.clientHash === clientHash && !row.isSeed && row.createdAt > since),
      );
    },
    async hasSeedRun(workflowId) {
      return runs.some((row) => row.workflowId === workflowId && row.isSeed);
    },
    async countInFlightRuns(since) {
      return runs.filter(
        (row) =>
          (row.status === "queued" || row.status === "running") && row.createdAt > since,
      ).length;
    },
    async getRunDetail(runId) {
      return runs.find((row) => row.id === runId) ?? null;
    },
    async listRunsForWorkflow(workflowId, limit, seedOnly) {
      return runs
        .filter(
          (row) => row.workflowId === workflowId && (seedOnly === null || row.isSeed === seedOnly),
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, limit);
    },
    async claimRun(runId, startedAt) {
      const run = runs.find((row) => row.id === runId);
      if (!run || run.status !== "queued") return false;
      run.status = "running";
      run.startedAt = startedAt;
      return true;
    },
    async insertNodeRuns(runId, nodeRuns) {
      const run = runs.find((row) => row.id === runId);
      if (!run) return;
      for (const node of nodeRuns) {
        if (run.nodeRuns.some((existing) => existing.nodeId === node.nodeId)) continue;
        run.nodeRuns.push({
          nodeId: node.nodeId,
          nodeType: node.nodeType,
          label: node.label,
          status: "pending",
          upstreamNodeIds: node.upstreamNodeIds,
          inputText: null,
          outputText: null,
          outputJson: null,
          model: null,
          inputTokens: 0,
          outputTokens: 0,
          errorCode: null,
          errorMessage: null,
          startedAt: null,
          finishedAt: null,
        });
      }
    },
    async updateNodeRun(runId, nodeId, patch) {
      const run = runs.find((row) => row.id === runId);
      const nodeRun = run?.nodeRuns.find((row) => row.nodeId === nodeId);
      if (!nodeRun) return;
      nodeRun.status = patch.status;
      const defined = Object.fromEntries(
        Object.entries(patch).filter(
          ([key, value]) => key !== "status" && value !== undefined && value !== null,
        ),
      );
      Object.assign(nodeRun, defined);
    },
    async finishRun(runId, finish) {
      const run = runs.find((row) => row.id === runId);
      if (!run) return;
      run.status = finish.status;
      run.inputTokens = finish.inputTokens;
      run.outputTokens = finish.outputTokens;
      run.errorCode = finish.errorCode;
      run.errorMessage = finish.errorMessage;
      run.finishedAt = finish.finishedAt;
    },
    async markRunTimedOut(runId, finishedAt) {
      const run = runs.find((row) => row.id === runId);
      if (!run || (run.status !== "queued" && run.status !== "running")) return false;
      run.status = "failed";
      run.errorCode = "TIMEOUT";
      run.errorMessage = "Run exceeded the 10 minute limit.";
      run.finishedAt = finishedAt;
      return true;
    },
  };

  return { db, workflows, runs };
}
