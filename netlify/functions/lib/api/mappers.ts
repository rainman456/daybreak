import type {
  Brief,
  NodeRun,
  RunDetail,
  RunSummary,
  Workflow,
  WorkflowSummary,
} from "../../../../shared/api.types";
import type { NodeRunRow, RunDetailRow, RunRow, WorkflowRow } from "../db";
import { topoLevels } from "../../../../shared/graph.utils";

export function toWorkflowSummary(row: WorkflowRow): WorkflowSummary {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    isTemplate: row.isTemplate,
    nodeCount: row.graph.nodes.length,
    updatedAt: row.updatedAt,
  };
}

export function toWorkflow(row: WorkflowRow): Workflow {
  return { ...toWorkflowSummary(row), graph: row.graph, createdAt: row.createdAt };
}

export function toRunSummary(row: RunRow): RunSummary {
  return {
    id: row.id,
    workflowId: row.workflowId,
    status: row.status,
    isSeed: row.isSeed,
    createdAt: row.createdAt,
    finishedAt: row.finishedAt,
  };
}

export function toNodeRun(row: NodeRunRow): NodeRun {
  return {
    nodeId: row.nodeId,
    nodeType: row.nodeType,
    label: row.label,
    status: row.status,
    upstreamNodeIds: row.upstreamNodeIds,
    inputText: row.inputText,
    outputText: row.outputText,
    model: row.model,
    inputTokens: row.inputTokens,
    outputTokens: row.outputTokens,
    errorCode: row.errorCode,
    errorMessage: row.errorMessage,
    startedAt: row.startedAt,
    finishedAt: row.finishedAt,
  };
}

export function toRunDetail(row: RunDetailRow): RunDetail {
  const order = topoLevels(row.graphSnapshot).flat();
  const index = new Map(order.map((id, position) => [id, position]));
  const nodeRuns = [...row.nodeRuns]
    .sort(
      (a, b) =>
        (index.get(a.nodeId) ?? 0) - (index.get(b.nodeId) ?? 0) ||
        a.nodeId.localeCompare(b.nodeId),
    )
    .map(toNodeRun);
  const briefRow = row.nodeRuns.find(
    (nodeRun) => nodeRun.nodeType === "brief" && nodeRun.outputJson !== null,
  );
  const brief: Brief | null = briefRow?.outputJson ?? null;

  return {
    ...toRunSummary(row),
    startedAt: row.startedAt,
    errorCode: row.errorCode,
    errorMessage: row.errorMessage,
    inputTokens: row.inputTokens,
    outputTokens: row.outputTokens,
    graph: row.graphSnapshot,
    nodeRuns,
    brief,
  };
}
