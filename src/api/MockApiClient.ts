import type { Graph, RunDetail, RunSummary, Workflow, WorkflowSummary } from '../types';
import { validateGraph } from '../validation';
import { ApiClientError, type ApiClient } from './ApiClient';
import {
  createSimulatedRunRecord,
  detectRunTriggers,
  materializeSimulatedRun,
  type SimulatedRunRecord,
} from './mockRunEngine';
import { SEED_RUNS, TEMPLATE_WORKFLOWS } from './mockTemplates';

const MIN_LATENCY_MS = 200;
const MAX_LATENCY_MS = 600;

function simulateLatency(): Promise<void> {
  const duration =
    MIN_LATENCY_MS + Math.floor(Math.random() * (MAX_LATENCY_MS - MIN_LATENCY_MS + 1));
  return new Promise((resolve) => {
    setTimeout(resolve, duration);
  });
}

function toWorkflowSummary(workflow: Workflow): WorkflowSummary {
  return {
    id: workflow.id,
    slug: workflow.slug,
    name: workflow.name,
    description: workflow.description,
    isTemplate: workflow.isTemplate,
    nodeCount: workflow.nodeCount,
    updatedAt: workflow.updatedAt,
  };
}

function toRunSummary(run: RunDetail): RunSummary {
  return {
    id: run.id,
    workflowId: run.workflowId,
    status: run.status,
    isSeed: run.isSeed,
    createdAt: run.createdAt,
    finishedAt: run.finishedAt,
  };
}

export class MockApiClient implements ApiClient {
  private workflows = new Map<string, Workflow>();
  private editTokens = new Map<string, string>();
  private seedRuns = new Map<string, { detail: RunDetail; seq: number }>();
  private liveRuns = new Map<string, SimulatedRunRecord>();
  private sequence = 1;
  private sessionTag = Math.random().toString(36).slice(2, 6);

  constructor() {
    for (const template of TEMPLATE_WORKFLOWS) {
      this.workflows.set(template.id, structuredClone(template));
    }
    for (const seedRun of SEED_RUNS) {
      this.seedRuns.set(seedRun.id, {
        detail: structuredClone(seedRun),
        seq: this.sequence++,
      });
    }
  }

  private findWorkflow(idOrSlug: string): Workflow | undefined {
    const direct = this.workflows.get(idOrSlug);
    if (direct) {
      return direct;
    }
    for (const workflow of this.workflows.values()) {
      if (workflow.slug !== null && workflow.slug === idOrSlug) {
        return workflow;
      }
    }
    return undefined;
  }

  private createToken(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `tok-${crypto.randomUUID()}`;
    }
    return `tok-${Date.now()}-${this.sequence++}`;
  }

  async listWorkflows(): Promise<WorkflowSummary[]> {
    await simulateLatency();
    return Array.from(this.workflows.values())
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map(toWorkflowSummary);
  }

  async getWorkflow(idOrSlug: string): Promise<Workflow> {
    await simulateLatency();
    const workflow = this.findWorkflow(idOrSlug);
    if (!workflow) {
      throw new ApiClientError(404, 'NOT_FOUND', `Workflow "${idOrSlug}" not found.`);
    }
    return structuredClone(workflow);
  }

  async createWorkflow(input: {
    name: string;
    description?: string;
    graph: Graph;
  }): Promise<{ workflow: Workflow; editToken: string }> {
    await simulateLatency();
    const graph = structuredClone(input.graph);
    const triggers = detectRunTriggers(graph);
    if (triggers.networkError) {
      throw new ApiClientError(0, 'NETWORK_ERROR', 'Network error. Check your connection and try again.');
    }
    const issues = validateGraph(graph);
    if (issues.length > 0) {
      throw new ApiClientError(
        400,
        'VALIDATION_ERROR',
        'Workflow failed validation on the server.',
        { details: issues },
      );
    }
    if (triggers.serverValidationNodeId) {
      throw new ApiClientError(
        400,
        'VALIDATION_ERROR',
        'Workflow failed validation on the server.',
        {
          details: [
            {
              code: 'FIELD_TOO_LONG',
              nodeId: triggers.serverValidationNodeId,
              message: 'Server validation rejected this input node text.',
            },
          ],
        },
      );
    }
    const now = new Date().toISOString();
    const id = `wf-${this.sessionTag}-${this.sequence++}`;
    const editToken = this.createToken();
    const workflow: Workflow = {
      id,
      slug: null,
      name: input.name,
      description: input.description ?? '',
      isTemplate: false,
      nodeCount: graph.nodes.length,
      createdAt: now,
      updatedAt: now,
      graph,
    };
    this.workflows.set(id, workflow);
    this.editTokens.set(id, editToken);
    return { workflow: structuredClone(workflow), editToken };
  }

  async updateWorkflow(
    id: string,
    editToken: string,
    patch: { name?: string; description?: string; graph?: Graph },
  ): Promise<Workflow> {
    await simulateLatency();
    const existing = this.workflows.get(id);
    if (!existing) {
      throw new ApiClientError(404, 'NOT_FOUND', `Workflow "${id}" not found.`);
    }
    if (existing.isTemplate) {
      throw new ApiClientError(403, 'FORBIDDEN', 'Template workflows are read-only.');
    }
    const expectedToken = this.editTokens.get(id);
    if (!expectedToken || expectedToken !== editToken) {
      throw new ApiClientError(403, 'FORBIDDEN', 'Invalid edit token for this workflow.');
    }
    const nextGraph = patch.graph ? structuredClone(patch.graph) : structuredClone(existing.graph);
    const triggers = detectRunTriggers(nextGraph);
    if (triggers.networkError) {
      throw new ApiClientError(0, 'NETWORK_ERROR', 'Network error. Check your connection and try again.');
    }
    const issues = validateGraph(nextGraph);
    if (issues.length > 0) {
      throw new ApiClientError(
        400,
        'VALIDATION_ERROR',
        'Workflow failed validation on the server.',
        { details: issues },
      );
    }
    if (triggers.serverValidationNodeId) {
      throw new ApiClientError(
        400,
        'VALIDATION_ERROR',
        'Workflow failed validation on the server.',
        {
          details: [
            {
              code: 'FIELD_TOO_LONG',
              nodeId: triggers.serverValidationNodeId,
              message: 'Server validation rejected this input node text.',
            },
          ],
        },
      );
    }
    const updated: Workflow = {
      ...existing,
      name: patch.name !== undefined ? patch.name : existing.name,
      description: patch.description !== undefined ? patch.description : existing.description,
      graph: nextGraph,
      nodeCount: nextGraph.nodes.length,
      updatedAt: new Date().toISOString(),
    };
    this.workflows.set(id, updated);
    return structuredClone(updated);
  }

  async listRuns(
    workflowId: string,
    opts?: { limit?: number; seedOnly?: boolean },
  ): Promise<RunSummary[]> {
    await simulateLatency();
    const workflow = this.findWorkflow(workflowId);
    if (!workflow) {
      throw new ApiClientError(404, 'NOT_FOUND', `Workflow "${workflowId}" not found.`);
    }

    const nowMs = Date.now();
    const entries: Array<{ summary: RunSummary; seq: number }> = [];

    for (const { detail, seq } of this.seedRuns.values()) {
      if (detail.workflowId === workflow.id) {
        entries.push({ summary: toRunSummary(detail), seq });
      }
    }

    if (!opts?.seedOnly) {
      for (const record of this.liveRuns.values()) {
        if (record.workflowId === workflow.id) {
          const detail = materializeSimulatedRun(record, nowMs);
          entries.push({ summary: toRunSummary(detail), seq: record.createdSeq });
        }
      }
    }

    entries.sort((a, b) => {
      const timeDiff = b.summary.createdAt.localeCompare(a.summary.createdAt);
      return timeDiff !== 0 ? timeDiff : b.seq - a.seq;
    });

    const summaries = entries.map((entry) => entry.summary);
    if (opts?.limit !== undefined) {
      return summaries.slice(0, Math.max(0, opts.limit));
    }
    return summaries;
  }

  async createRun(input: {
    workflowId: string;
    inputOverrides?: Record<string, string>;
  }): Promise<RunDetail> {
    await simulateLatency();
    const workflow = this.findWorkflow(input.workflowId);
    if (!workflow) {
      throw new ApiClientError(404, 'NOT_FOUND', `Workflow "${input.workflowId}" not found.`);
    }

    const snapshot = structuredClone(workflow.graph);
    if (input.inputOverrides) {
      for (const node of snapshot.nodes) {
        if (node.type === 'input' && Object.hasOwn(input.inputOverrides, node.id)) {
          node.data.text = input.inputOverrides[node.id];
        }
      }
    }

    const triggers = detectRunTriggers(snapshot);
    if (triggers.networkError) {
      throw new ApiClientError(0, 'NETWORK_ERROR', 'Network error. Check your connection and try again.');
    }
    if (triggers.serverValidationNodeId) {
      throw new ApiClientError(
        400,
        'VALIDATION_ERROR',
        'Run input failed validation on the server.',
        {
          details: [
            {
              code: 'FIELD_TOO_LONG',
              nodeId: triggers.serverValidationNodeId,
              message: 'Server validation rejected this input text for execution.',
            },
          ],
        },
      );
    }
    if (triggers.runsDisabled) {
      throw new ApiClientError(503, 'RUNS_DISABLED', 'Workflow runs are currently disabled.');
    }
    if (triggers.rateLimited) {
      throw new ApiClientError(
        429,
        'RATE_LIMITED',
        'Too many runs requested. Please try again shortly.',
        { retryAfterSeconds: 30 },
      );
    }

    const createdAtMs = Date.now();
    const createdSeq = this.sequence++;
    const record = createSimulatedRunRecord({
      id: `run-${createdSeq}`,
      workflowId: workflow.id,
      graph: snapshot,
      createdAtMs,
      createdSeq,
      triggers,
    });

    this.liveRuns.set(record.id, record);
    return materializeSimulatedRun(record, createdAtMs);
  }

  async getRun(id: string): Promise<RunDetail> {
    await simulateLatency();
    const seed = this.seedRuns.get(id);
    if (seed) {
      return structuredClone(seed.detail);
    }
    const live = this.liveRuns.get(id);
    if (live) {
      return materializeSimulatedRun(live, Date.now());
    }
    throw new ApiClientError(404, 'NOT_FOUND', `Run "${id}" not found.`);
  }

  async shareViaWebhook(input: { webhookUrl: string; text: string }): Promise<void> {
    await simulateLatency();
    if (!/^https:\/\/(hooks\.slack\.com|(ptb\.|canary\.)?discord(app)?\.com)\//.test(input.webhookUrl)) {
      throw new ApiClientError(
        400,
        'VALIDATION_ERROR',
        'Only Slack or Discord webhook URLs are supported.',
      );
    }
    if (input.webhookUrl.includes('FAIL')) {
      throw new ApiClientError(
        502,
        'INTERNAL',
        'The webhook rejected the message. Check the URL and try again.',
      );
    }
  }
}
