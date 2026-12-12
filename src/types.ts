export type NodeType = 'input' | 'ai' | 'join' | 'brief';

export interface Position {
  x: number;
  y: number;
}

interface BaseNode {
  id: string;
  position: Position;
}

export interface InputNode extends BaseNode {
  type: 'input';
  data: {
    label: string;
    text: string;
  };
}

export interface AiNode extends BaseNode {
  type: 'ai';
  data: {
    label: string;
    prompt: string;
    maxTokens?: number;
  };
}

export interface JoinNode extends BaseNode {
  type: 'join';
  data: {
    label: string;
  };
}

export interface BriefNode extends BaseNode {
  type: 'brief';
  data: {
    label: string;
    prompt: string;
    maxTokens?: number;
  };
}

export type GraphNode = InputNode | AiNode | JoinNode | BriefNode;

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
}

export interface Graph {
  version: 1;
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export type RunStatus = 'queued' | 'running' | 'succeeded' | 'failed';
export type NodeRunStatus = 'pending' | 'running' | 'succeeded' | 'failed' | 'skipped';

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

export interface ValidationIssue {
  code: string;
  message: string;
  nodeId?: string;
  edgeId?: string;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
    retryAfterSeconds?: number;
  };
}
