import type { Graph, NodeType } from "./graph.schema";

export type ApiErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "RATE_LIMITED"
  | "RUNS_DISABLED"
  | "INTERNAL";

export interface ApiError {
  error: {
    code: ApiErrorCode;
    message: string;
    details?: unknown;
    retryAfterSeconds?: number;
  };
}

export type RunStatus = "queued" | "running" | "succeeded" | "failed";
export type NodeRunStatus = "pending" | "running" | "succeeded" | "failed" | "skipped";

export interface WorkflowSummary {
  id: string;
  slug: string | null;
  name: string;
  description: string;
  isTemplate: boolean;
  nodeCount: number;
  updatedAt: string;
}

export interface Workflow extends WorkflowSummary {
  graph: Graph;
  createdAt: string;
}

export interface NodeRun {
  nodeId: string;
  nodeType: NodeType;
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

export interface BriefSegment {
  text: string;
  sources: string[];
}

export interface Brief {
  segments: BriefSegment[];
  provenanceDegraded: boolean;
}

export interface RunSummary {
  id: string;
  workflowId: string;
  status: RunStatus;
  isSeed: boolean;
  createdAt: string;
  finishedAt: string | null;
}

export interface RunDetail extends RunSummary {
  startedAt: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  inputTokens: number;
  outputTokens: number;
  graph: Graph;
  nodeRuns: NodeRun[];
  brief: Brief | null;
}
