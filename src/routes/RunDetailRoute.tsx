import { Clock, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { NodeInspector } from '../features/graph/NodeInspector';
import { WorkflowCanvas } from '../features/graph/WorkflowCanvas';
import { AppShell } from '../features/layout/AppShell';
import { RunOutcomePanel } from '../features/run/RunOutcomePanel';
import { RUN_STATUS_META } from '../features/run/runStatusMeta';
import { RunStatusIcon } from '../features/run/RunSummaryBar';
import { useRunDetail } from '../features/run/useRunDetail';
import { useRunProvenance } from '../features/run/useRunProvenance';

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

function formatDuration(startedAt: string | null, finishedAt: string | null): string | null {
  if (!startedAt || !finishedAt) return null;
  const start = Date.parse(startedAt);
  const end = Date.parse(finishedAt);
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return null;
  const seconds = (end - start) / 1000;
  return seconds < 60 ? `${seconds.toFixed(1)}s` : `${Math.floor(seconds / 60)}m ${Math.round(seconds % 60)}s`;
}

export function RunDetailRoute() {
  const { runId = '' } = useParams<{ runId: string }>();
  const { state, reload } = useRunDetail(runId);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedSegmentIndex, setSelectedSegmentIndex] = useState<number | null>(null);

  useEffect(() => {
    setSelectedNodeId(null);
    setSelectedSegmentIndex(null);
  }, [runId]);

  const activeRun = state.status === 'ready' ? state.run : null;
  const { nodeRunsById, nodeStatuses, directSourceNodeIds, highlightedNodeIds } = useRunProvenance(
    activeRun,
    selectedSegmentIndex,
  );

  const workflowHref =
    state.status === 'ready' ? `/w/${encodeURIComponent(state.run.workflowId)}` : '/';

  const breadcrumbs =
    state.status === 'ready'
      ? [
          { label: 'Workflows', to: '/' },
          { label: state.workflowName ?? state.run.workflowId, to: workflowHref },
          { label: state.run.id },
        ]
      : [
          { label: 'Workflows', to: '/' },
          { label: runId },
        ];

  const headerAction =
    state.status === 'ready' ? (
      <Link
        to={workflowHref}
        className="shrink-0 rounded-sm text-[13px] font-medium text-harbor-ink-soft whitespace-nowrap underline-offset-4 transition-colors hover:text-harbor-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-harbor-accent"
      >
        Open workflow
      </Link>
    ) : undefined;

  return (
    <AppShell fullWidth breadcrumbs={breadcrumbs} headerAction={headerAction}>
      {state.status === 'loading' && (
        <div
          role="status"
          aria-live="polite"
          aria-busy="true"
          className="flex min-h-0 flex-1 flex-col bg-harbor-wash-b"
        >
          <span className="sr-only">Loading run details</span>
          <div className="border-b border-harbor-rule bg-white px-5 py-4 sm:px-7">
            <div className="h-6 w-48 animate-pulse rounded bg-harbor-tint-strong" />
            <div className="mt-2 h-4 w-80 max-w-full animate-pulse rounded bg-harbor-hover" />
          </div>
          <div className="flex min-h-0 flex-1 flex-col lg:flex-row lg:gap-3.5 lg:p-3.5">
            <div className="flex-1 animate-pulse bg-harbor-wash-b lg:rounded-2xl lg:border lg:border-harbor-border-soft" />
            <div className="h-48 border-t border-harbor-border bg-white p-6 lg:h-auto lg:w-[348px] lg:rounded-2xl lg:border xl:w-[376px]">
              <div className="h-4 w-28 rounded bg-harbor-tint-strong" />
              <div className="mt-3 h-4 w-full rounded bg-harbor-hover" />
              <div className="mt-2 h-4 w-4/5 rounded bg-harbor-hover" />
            </div>
          </div>
        </div>
      )}

      {state.status === 'error' && (
        <div className="mx-auto w-full max-w-[1160px] px-6 py-12 sm:px-8">
          <div
            role="alert"
            className="conservatory-card-shadow max-w-xl rounded-[16px] border border-red-200 bg-white p-6 text-sm text-harbor-ink"
          >
            <p className="font-display text-base font-semibold text-red-700">
              {state.code === 'NOT_FOUND' ? 'Run not found' : 'Failed to load run'}
            </p>
            <p className="mt-1.5 leading-relaxed text-harbor-ink-soft">{state.message}</p>
            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <Link
                to="/"
                className="inline-flex min-h-10 items-center rounded-[9px] bg-harbor-accent px-4 py-2 text-sm font-semibold text-white whitespace-nowrap transition-colors hover:bg-harbor-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
              >
                Back to workflows
              </Link>
              {state.code !== 'NOT_FOUND' && (
                <button
                  type="button"
                  onClick={() => void reload()}
                  className="inline-flex min-h-10 items-center rounded-[9px] border border-harbor-border bg-white px-4 py-2 text-sm font-semibold text-harbor-ink whitespace-nowrap transition-colors hover:bg-harbor-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
                >
                  Try again
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {state.status === 'ready' && (() => {
        const { run } = state;
        const statusMeta = RUN_STATUS_META[run.status];
        const duration = formatDuration(run.startedAt, run.finishedAt);
        const finishedCount = run.nodeRuns.filter(
          (item) =>
            item.status === 'succeeded' || item.status === 'failed' || item.status === 'skipped',
        ).length;
        const isTerminal = run.status === 'succeeded' || run.status === 'failed';

        return (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="shrink-0 border-b border-harbor-rule bg-white px-5 py-3 sm:px-7">
              <div className="flex flex-col gap-1.5 md:flex-row md:items-baseline md:justify-between md:gap-8">
                <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
                  <h1 className="truncate font-mono text-lg font-medium tracking-tight text-harbor-ink">
                    {run.id}
                  </h1>
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${statusMeta.textClass}`}
                  >
                    <RunStatusIcon status={run.status} />
                    <span>{statusMeta.label}</span>
                  </span>
                  {run.isSeed && (
                    <span className="text-xs text-harbor-muted whitespace-nowrap">
                      · Saved demo run
                    </span>
                  )}
                </div>

                <p className="shrink-0 text-xs text-harbor-muted tabular-nums whitespace-nowrap">
                  {finishedCount}/{run.nodeRuns.length} steps ·{' '}
                  <span className="font-mono text-harbor-ink-soft">
                    {run.inputTokens.toLocaleString('en-US')} in /{' '}
                    {run.outputTokens.toLocaleString('en-US')} out tokens
                  </span>
                  {duration ? ` · ${duration}` : ''} · {formatTimestamp(run.createdAt)}
                </p>
              </div>
              <p className="mt-0.5 text-xs text-harbor-ink-soft">
                Snapshot of{' '}
                <Link
                  to={workflowHref}
                  className="rounded-sm font-semibold text-harbor-accent underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
                >
                  {state.workflowName ?? run.workflowId}
                </Link>
              </p>
            </div>

            {state.timedOut && (
              <div
                role="status"
                aria-live="polite"
                className="flex shrink-0 flex-wrap items-center justify-between gap-4 border-b border-amber-200 bg-amber-50/75 px-5 py-2.5 text-xs text-amber-950 sm:px-7"
              >
                <span className="inline-flex items-center gap-2">
                  <Clock className="h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
                  <span>Polling timed out after 180 seconds. The run may still finish.</span>
                </span>
                <button
                  type="button"
                  onClick={() => void reload()}
                  className="rounded-sm font-semibold text-amber-950 underline-offset-2 whitespace-nowrap hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
                >
                  Check again
                </button>
              </div>
            )}

            {state.isPolling && state.pollError && (
              <div
                role="status"
                aria-live="polite"
                className="shrink-0 border-b border-amber-200 bg-amber-50/65 px-5 py-2 text-xs text-amber-900 sm:px-7"
              >
                Temporary error refreshing run status ({state.pollError}). Retrying…
              </div>
            )}

            <div className="relative flex min-h-0 flex-1 flex-col bg-harbor-wash-b md:flex-row md:gap-2.5 md:p-2.5">
              <div className="flex min-h-0 min-w-0 flex-1 flex-col md:gap-2.5">
                <WorkflowCanvas
                  workflowKey={run.id}
                  graph={run.graph}
                  selectedNodeId={selectedNodeId}
                  onSelectNode={setSelectedNodeId}
                  editable={false}
                  nodeStatuses={nodeStatuses}
                  highlightedNodeIds={highlightedNodeIds}
                  directSourceNodeIds={directSourceNodeIds}
                />
                {isTerminal ? (
                  <RunOutcomePanel
                    run={run}
                    selectedSegmentIndex={selectedSegmentIndex}
                    onSelectSegment={setSelectedSegmentIndex}
                    onSelectNode={setSelectedNodeId}
                  />
                ) : (
                  <div
                    role="status"
                    aria-live="polite"
                    className="lg:conservatory-panel-shadow flex shrink-0 items-center gap-2 border-t border-harbor-border bg-white px-5 py-4 text-xs text-harbor-ink-soft sm:px-6 lg:rounded-2xl lg:border"
                  >
                    <Loader2
                      className="h-3.5 w-3.5 shrink-0 animate-spin text-harbor-accent motion-reduce:animate-none"
                      aria-hidden="true"
                    />
                    <span>
                      Run is {run.status}. The brief and provenance trace will appear here once it
                      finishes.
                    </span>
                  </div>
                )}
              </div>

              <NodeInspector
                graph={run.graph}
                selectedNodeId={selectedNodeId}
                onSelectNode={setSelectedNodeId}
                editable={false}
                nodeRunsById={nodeRunsById}
              />
            </div>
          </div>
        );
      })()}
    </AppShell>
  );
}
