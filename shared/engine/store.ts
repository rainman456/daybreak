import type { NodeType } from "../graph.schema";
import type { BriefOutput } from "./parse-brief";

export type NodeRunStatus = "pending" | "running" | "succeeded" | "failed" | "skipped";

export interface NodeRunInit {
  nodeId: string;
  nodeType: NodeType;
  label: string;
  upstreamNodeIds: string[];
}

export interface NodeRunSuccess {
  inputText: string | null;
  outputText: string;
  outputJson: BriefOutput | null;
  inputTokens: number;
  outputTokens: number;
  finishedAt: string;
}

export interface NodeRunFailure {
  errorCode: string;
  errorMessage: string;
  finishedAt: string;
}

export interface RunFinish {
  status: "succeeded" | "failed";
  inputTokens: number;
  outputTokens: number;
  errorCode: string | null;
  errorMessage: string | null;
  finishedAt: string;
}

export interface RunStore {
  claimRun(input: { runId: string; startedAt: string }): Promise<boolean>;
  createNodeRuns(input: { runId: string; nodeRuns: NodeRunInit[] }): Promise<void>;
  markNodeRunning(input: { runId: string; nodeId: string; startedAt: string }): Promise<void>;
  completeNode(input: { runId: string; nodeId: string; result: NodeRunSuccess }): Promise<void>;
  failNode(input: { runId: string; nodeId: string; error: NodeRunFailure }): Promise<void>;
  skipNode(input: { runId: string; nodeId: string; error: NodeRunFailure }): Promise<void>;
  finishRun(input: { runId: string } & RunFinish): Promise<void>;
}
