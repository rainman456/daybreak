import type { Graph, RunDetail, RunSummary, Workflow, WorkflowSummary } from '../types';

export class ApiClientError extends Error {
  status: number;
  code: string;
  details?: unknown;
  retryAfterSeconds?: number;

  constructor(
    status: number,
    code: string,
    message?: string,
    options?: { details?: unknown; retryAfterSeconds?: number },
  ) {
    super(message ?? code);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = options?.details;
    this.retryAfterSeconds = options?.retryAfterSeconds;
  }
}

export interface ApiClient {
  listWorkflows(): Promise<WorkflowSummary[]>;
  getWorkflow(idOrSlug: string): Promise<Workflow>;
  createWorkflow(input: {
    name: string;
    description?: string;
    graph: Graph;
  }): Promise<{ workflow: Workflow; editToken: string }>;
  updateWorkflow(
    id: string,
    editToken: string,
    patch: { name?: string; description?: string; graph?: Graph },
  ): Promise<Workflow>;
  listRuns(workflowId: string, opts?: { limit?: number; seedOnly?: boolean }): Promise<RunSummary[]>;
  createRun(input: { workflowId: string; inputOverrides?: Record<string, string> }): Promise<RunDetail>;
  getRun(id: string): Promise<RunDetail>;
  shareViaWebhook(input: { webhookUrl: string; text: string }): Promise<void>;
}
