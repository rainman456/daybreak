import type {
  ApiError,
  ApiErrorCode,
  Graph,
  RunDetail,
  RunSummary,
  Workflow,
  WorkflowSummary,
} from '../types';
import { ApiClientError, type ApiClient } from './ApiClient';

const DEFAULT_RUN_LIST_LIMIT = 20;

function defaultErrorCode(status: number): ApiErrorCode | `HTTP_${number}` {
  switch (status) {
    case 400:
      return 'VALIDATION_ERROR';
    case 401:
      return 'UNAUTHORIZED';
    case 403:
      return 'FORBIDDEN';
    case 404:
      return 'NOT_FOUND';
    case 429:
      return 'RATE_LIMITED';
    case 503:
      return 'RUNS_DISABLED';
    case 500:
      return 'INTERNAL';
    default:
      return `HTTP_${status}`;
  }
}

export function parseRetryAfterHeader(value: string | null, nowMs = Date.now()): number | undefined {
  if (!value) {
    return undefined;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }
  if (/^\d+$/.test(trimmed)) {
    const seconds = Number.parseInt(trimmed, 10);
    return Number.isFinite(seconds) ? Math.max(0, seconds) : undefined;
  }
  const timestampMs = Date.parse(trimmed);
  if (Number.isNaN(timestampMs)) {
    return undefined;
  }
  return Math.max(0, Math.ceil((timestampMs - nowMs) / 1000));
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, '');
}

async function readJsonSafely(response: Response): Promise<{ ok: true; data: unknown } | { ok: false }> {
  const text = await response.text();
  if (!text) {
    return { ok: true, data: null };
  }
  try {
    return { ok: true, data: JSON.parse(text) as unknown };
  } catch {
    return { ok: false };
  }
}

function buildHttpError(response: Response, body: unknown): ApiClientError {
  const errorPayload =
    body && typeof body === 'object' && 'error' in body
      ? (body as Partial<ApiError>).error
      : undefined;

  const code =
    typeof errorPayload?.code === 'string' && errorPayload.code.trim().length > 0
      ? errorPayload.code
      : defaultErrorCode(response.status);

  const message =
    typeof errorPayload?.message === 'string' && errorPayload.message.trim().length > 0
      ? errorPayload.message
      : response.statusText || `Request failed with status ${response.status}.`;

  const details = errorPayload?.details;

  let retryAfterSeconds: number | undefined;
  if (
    typeof errorPayload?.retryAfterSeconds === 'number' &&
    Number.isFinite(errorPayload.retryAfterSeconds)
  ) {
    retryAfterSeconds = Math.max(0, Math.ceil(errorPayload.retryAfterSeconds));
  } else if (response.status === 429) {
    retryAfterSeconds = parseRetryAfterHeader(response.headers.get('retry-after'));
  }

  return new ApiClientError(response.status, code, message, {
    details,
    retryAfterSeconds,
  });
}

function expectObjectField<T>(data: unknown, field: string, status: number): T {
  if (!data || typeof data !== 'object' || !(field in data)) {
    throw new ApiClientError(
      status,
      'INVALID_RESPONSE',
      `Server response was missing the expected "${field}" field.`,
    );
  }
  return (data as Record<string, T>)[field];
}

export class HttpApiClient implements ApiClient {
  private readonly baseUrl: string;

  constructor(baseUrl = '') {
    this.baseUrl = normalizeBaseUrl(baseUrl);
  }

  private async request(
    path: string,
    options: {
      method: 'GET' | 'POST' | 'PUT';
      headers?: Record<string, string>;
      body?: unknown;
    },
  ): Promise<{ status: number; data: unknown }> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...options.headers,
    };

    const init: RequestInit = {
      method: options.method,
      headers,
    };

    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(options.body);
    }

    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, init);
    } catch {
      throw new ApiClientError(
        0,
        'NETWORK_ERROR',
        'Network error. Check your connection and try again.',
      );
    }

    const parsed = await readJsonSafely(response);

    if (!response.ok) {
      throw buildHttpError(response, parsed.ok ? parsed.data : null);
    }

    if (!parsed.ok) {
      throw new ApiClientError(
        response.status,
        'INVALID_RESPONSE',
        'Server returned an unexpected non-JSON response.',
      );
    }

    return { status: response.status, data: parsed.data };
  }

  async listWorkflows(): Promise<WorkflowSummary[]> {
    const { status, data } = await this.request('/api/workflows', { method: 'GET' });
    return expectObjectField<WorkflowSummary[]>(data, 'workflows', status);
  }

  async getWorkflow(idOrSlug: string): Promise<Workflow> {
    const { status, data } = await this.request(
      `/api/workflows/${encodeURIComponent(idOrSlug)}`,
      { method: 'GET' },
    );
    return expectObjectField<Workflow>(data, 'workflow', status);
  }

  async createWorkflow(input: {
    name: string;
    description?: string;
    graph: Graph;
  }): Promise<{ workflow: Workflow; editToken: string }> {
    const body: { name: string; description?: string; graph: Graph } = {
      name: input.name,
      graph: input.graph,
    };
    if (input.description !== undefined) {
      body.description = input.description;
    }

    const { status, data } = await this.request('/api/workflows', {
      method: 'POST',
      body,
    });
    const workflow = expectObjectField<Workflow>(data, 'workflow', status);
    const editToken = expectObjectField<string>(data, 'editToken', status);
    return { workflow, editToken };
  }

  async updateWorkflow(
    id: string,
    editToken: string,
    patch: { name?: string; description?: string; graph?: Graph },
  ): Promise<Workflow> {
    const { status, data } = await this.request(
      `/api/workflows/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        headers: { 'x-edit-token': editToken },
        body: patch,
      },
    );
    return expectObjectField<Workflow>(data, 'workflow', status);
  }

  async listRuns(
    workflowId: string,
    opts?: { limit?: number; seedOnly?: boolean },
  ): Promise<RunSummary[]> {
    const limit = opts?.limit ?? DEFAULT_RUN_LIST_LIMIT;
    const seed = opts?.seedOnly ?? false;
    const params = new URLSearchParams({
      limit: String(limit),
      seed: String(seed),
    });
    const { status, data } = await this.request(
      `/api/workflows/${encodeURIComponent(workflowId)}/runs?${params.toString()}`,
      { method: 'GET' },
    );
    return expectObjectField<RunSummary[]>(data, 'runs', status);
  }

  async createRun(input: {
    workflowId: string;
    inputOverrides?: Record<string, string>;
  }): Promise<RunDetail> {
    const body: { workflowId: string; inputOverrides?: Record<string, string> } = {
      workflowId: input.workflowId,
    };
    if (input.inputOverrides !== undefined) {
      body.inputOverrides = input.inputOverrides;
    }

    const { status, data } = await this.request('/api/runs', {
      method: 'POST',
      body,
    });
    return expectObjectField<RunDetail>(data, 'run', status);
  }

  async getRun(id: string): Promise<RunDetail> {
    const { status, data } = await this.request(`/api/runs/${encodeURIComponent(id)}`, {
      method: 'GET',
    });
    return expectObjectField<RunDetail>(data, 'run', status);
  }

  async shareViaWebhook(input: { webhookUrl: string; text: string }): Promise<void> {
    await this.request('/api/share/webhook', {
      method: 'POST',
      body: input,
    });
  }
}
