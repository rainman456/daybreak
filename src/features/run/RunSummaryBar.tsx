import { AlertCircle, CheckCircle2, Clock, Loader2, X, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { RunStatus } from '../../types';
import { RUN_STATUS_META } from './runStatusMeta';
import { SeedRunFallback } from './SeedRunFallback';
import type { RunnerState } from './useWorkflowRunner';

interface RunSummaryBarProps {
  workflowId: string;
  state: RunnerState;
  nodeLabelsById?: ReadonlyMap<string, string>;
  onSelectNode?: (nodeId: string) => void;
  onDismiss: () => void;
}

export function RunStatusIcon({ status }: { status: RunStatus }) {
  switch (status) {
    case 'queued':
      return <Clock className="h-3.5 w-3.5 shrink-0 text-harbor-muted" aria-hidden="true" />;
    case 'running':
      return (
        <Loader2
          className="h-3.5 w-3.5 shrink-0 animate-spin text-harbor-accent motion-reduce:animate-none"
          aria-hidden="true"
        />
      );
    case 'succeeded':
      return <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-green-800" aria-hidden="true" />;
    case 'failed':
      return <XCircle className="h-3.5 w-3.5 shrink-0 text-red-700" aria-hidden="true" />;
  }
}

function formatRetryClockTime(timestampMs: number): string {
  return new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(timestampMs));
}

function RateLimitNotice({ retryAtMs }: { retryAtMs: number }) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const secondsLeft = Math.max(0, Math.ceil((retryAtMs - nowMs) / 1000));

  useEffect(() => {
    setNowMs(Date.now());
    if (Date.now() >= retryAtMs) {
      return;
    }
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (current >= retryAtMs) {
        window.clearInterval(timer);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [retryAtMs]);

  if (secondsLeft === 0) {
    return <span>Rate limit window elapsed. You can try running again now.</span>;
  }

  return (
    <span className="tabular-nums">
      Rate limit reached. Retry in <span className="font-mono font-medium">{secondsLeft}s</span> (at{' '}
      {formatRetryClockTime(retryAtMs)}).
    </span>
  );
}

export function RunSummaryBar({
  workflowId,
  state,
  nodeLabelsById,
  onSelectNode,
  onDismiss,
}: RunSummaryBarProps) {
  if (state.phase === 'idle') {
    return null;
  }

  if (state.phase === 'starting') {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex shrink-0 items-center gap-2 border-b border-harbor-rule bg-white px-5 py-2.5 text-xs text-harbor-ink-soft sm:px-7"
      >
        <Loader2
          className="h-3.5 w-3.5 shrink-0 animate-spin text-harbor-accent motion-reduce:animate-none"
          aria-hidden="true"
        />
        <span>Starting run…</span>
      </div>
    );
  }

  if (state.phase === 'start_error') {
    const isRateLimited = state.code === 'RATE_LIMITED' || state.status === 429;
    const isRunsDisabled = state.code === 'RUNS_DISABLED' || state.status === 503;
    const offerSeedFallback = isRateLimited || isRunsDisabled;

    return (
      <div
        role="alert"
        className="shrink-0 space-y-2 border-b border-red-200 bg-red-50/75 px-5 py-2.5 text-xs text-red-900 sm:px-7"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-red-600" aria-hidden="true" />
              {isRateLimited && state.retryAtMs !== undefined ? (
                <RateLimitNotice retryAtMs={state.retryAtMs} />
              ) : (
                <span>{state.message}</span>
              )}
              {state.code && (
                <span className="font-mono text-red-700">({state.code})</span>
              )}
            </div>

            {offerSeedFallback && (
              <div className="pl-5">
                <SeedRunFallback workflowId={workflowId} />
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss run error"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-red-700 transition-colors hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {state.validationIssues.length > 0 && (
          <ul className="space-y-1 pl-5 text-red-800">
            {state.validationIssues.map((issue, index) => {
              const nodeLabel = issue.nodeId
                ? (nodeLabelsById?.get(issue.nodeId) ?? issue.nodeId)
                : null;
              return (
                <li key={`${issue.code}-${index}`}>
                  {issue.nodeId && onSelectNode ? (
                    <button
                      type="button"
                      onClick={() => onSelectNode(issue.nodeId!)}
                      className="rounded-sm font-medium text-red-900 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
                    >
                      {nodeLabel}
                    </button>
                  ) : nodeLabel ? (
                    <span className="font-medium text-red-900">{nodeLabel}</span>
                  ) : null}
                  {nodeLabel ? ': ' : ''}
                  {issue.message}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  }

  const { run } = state;
  const meta = RUN_STATUS_META[run.status];
  const runHref = `/r/${encodeURIComponent(run.id)}`;
  const finishedCount = run.nodeRuns.filter(
    (nodeRun) =>
      nodeRun.status === 'succeeded' ||
      nodeRun.status === 'failed' ||
      nodeRun.status === 'skipped',
  ).length;

  return (
    <div
      role={run.status === 'failed' ? 'alert' : 'status'}
      aria-live="polite"
      className={`shrink-0 space-y-1.5 border-b px-5 py-2.5 text-xs sm:px-7 ${
        run.status === 'failed'
          ? 'border-red-200 bg-red-50/55 text-harbor-ink'
          : state.phase === 'timed_out'
            ? 'border-amber-200 bg-amber-50/70 text-harbor-ink'
            : 'border-harbor-rule bg-white text-harbor-ink-soft'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 tabular-nums">
          {state.phase === 'timed_out' ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-amber-800 whitespace-nowrap">
              <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Polling timed out after 180s</span>
            </span>
          ) : (
            <span
              className={`inline-flex items-center gap-1.5 font-medium whitespace-nowrap ${meta.textClass}`}
            >
              <RunStatusIcon status={run.status} />
              <span>{meta.label}</span>
            </span>
          )}

          <span aria-hidden="true" className="text-harbor-border">
            ·
          </span>

          <span>
            Run{' '}
            <Link
              to={runHref}
              className="rounded-sm font-mono font-medium text-harbor-accent underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
            >
              {run.id}
            </Link>
          </span>

          <span aria-hidden="true" className="text-harbor-border">
            ·
          </span>

          <span>
            {finishedCount}/{run.nodeRuns.length} steps
          </span>

          <span aria-hidden="true" className="text-harbor-border">
            ·
          </span>

          <span className="font-mono text-harbor-muted">
            {run.inputTokens.toLocaleString('en-US')} in /{' '}
            {run.outputTokens.toLocaleString('en-US')} out tokens
          </span>

          {state.phase === 'polling' && state.pollError && (
            <>
              <span aria-hidden="true" className="text-harbor-border">
                ·
              </span>
              <span className="text-amber-800">Retrying status check ({state.pollError})</span>
            </>
          )}

          {state.phase === 'completed' && run.status === 'failed' && run.errorMessage && (
            <>
              <span aria-hidden="true" className="text-harbor-border">
                ·
              </span>
              <span className="text-red-700">{run.errorMessage}</span>
            </>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-3 whitespace-nowrap">
          <Link
            to={runHref}
            className="rounded-sm font-semibold text-harbor-accent underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
          >
            View run details
          </Link>

          {state.phase !== 'polling' && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Clear run status from canvas"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-harbor-muted transition-colors hover:bg-harbor-hover hover:text-harbor-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {state.phase === 'completed' && run.status === 'failed' && (
        <div>
          <SeedRunFallback workflowId={workflowId} />
        </div>
      )}
    </div>
  );
}
