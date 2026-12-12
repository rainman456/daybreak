import { ApiClientError } from '../../api/ApiClient';
import type { ValidationIssue } from '../../types';

export function isRateLimitError(
  error: unknown,
): error is ApiClientError & ({ status: 429 } | { code: 'RATE_LIMITED' }) {
  return (
    error instanceof ApiClientError &&
    (error.status === 429 || error.code === 'RATE_LIMITED')
  );
}

export function isRunsDisabledError(
  error: unknown,
): error is ApiClientError & ({ status: 503 } | { code: 'RUNS_DISABLED' }) {
  return (
    error instanceof ApiClientError &&
    (error.status === 503 || error.code === 'RUNS_DISABLED')
  );
}

export function isNetworkError(error: unknown): boolean {
  if (error instanceof ApiClientError) {
    return error.status === 0 || error.code === 'NETWORK_ERROR';
  }
  return error instanceof TypeError && /fetch|network/i.test(error.message);
}

export function extractServerValidationIssues(error: unknown): ValidationIssue[] {
  if (!(error instanceof ApiClientError) || !Array.isArray(error.details)) {
    return [];
  }
  const issues: ValidationIssue[] = [];
  for (const item of error.details) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    if (typeof record.code !== 'string' || typeof record.message !== 'string') continue;
    const issue: ValidationIssue = {
      // The API returns details produced by shared/graph.validate, so the code
      // is one of the shared ValidationCode values; the payload itself is untrusted.
      code: record.code as ValidationIssue['code'],
      message: record.message,
    };
    if (typeof record.nodeId === 'string') {
      issue.nodeId = record.nodeId;
    }
    if (typeof record.edgeId === 'string') {
      issue.edgeId = record.edgeId;
    }
    issues.push(issue);
  }
  return issues;
}

export function describeError(error: unknown, fallback: string): string {
  if (isNetworkError(error)) {
    return 'Network error. Check your connection and try again.';
  }
  if (error instanceof ApiClientError) {
    if (isRateLimitError(error)) {
      return error.retryAfterSeconds !== undefined
        ? `Rate limit reached. You can retry in ${error.retryAfterSeconds} seconds.`
        : 'Rate limit reached. Please wait a moment and try again.';
    }
    if (isRunsDisabledError(error)) {
      return error.message || 'Workflow runs are currently disabled.';
    }
    return error.message || fallback;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}
