import { ArrowRight, RefreshCw, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { RunSummary } from '../../types';
import { RUN_STATUS_META } from './runStatusMeta';
import { RunStatusIcon } from './RunSummaryBar';

export type RunHistoryState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; runs: RunSummary[] };

interface RunHistoryPanelProps {
  state: RunHistoryState;
  onRefresh: () => void;
  onClose: () => void;
}

function formatRunTime(iso: string): string {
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

export function RunHistoryPanel({ state, onRefresh, onClose }: RunHistoryPanelProps) {
  return (
    <section
      aria-label="Recent runs"
      className="shrink-0 border-b border-harbor-border bg-harbor-wash-c px-5 py-4 sm:px-7"
    >
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-baseline gap-2.5">
          <h2 className="font-display text-sm font-semibold text-harbor-ink">Recent runs</h2>
          {state.status === 'ready' && (
            <span className="text-xs text-harbor-muted tabular-nums">
              {state.runs.length} {state.runs.length === 1 ? 'run' : 'runs'}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            disabled={state.status === 'loading'}
            onClick={onRefresh}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-[9px] border border-harbor-border bg-white px-3 py-1.5 text-xs font-semibold text-harbor-ink whitespace-nowrap transition-colors hover:bg-harbor-hover disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
          >
            <RefreshCw className="h-3.5 w-3.5 text-harbor-muted" aria-hidden="true" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close recent runs"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-harbor-muted transition-colors hover:bg-harbor-tint hover:text-harbor-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="mt-3 max-h-60 overflow-y-auto">
        {state.status === 'loading' && (
          <div
            role="status"
            aria-live="polite"
            aria-busy="true"
            className="divide-y divide-harbor-rule rounded-[12px] border border-harbor-border bg-white"
          >
            <span className="sr-only">Loading recent runs</span>
            {[0, 1, 2].map((index) => (
              <div key={index} className="flex animate-pulse items-center justify-between px-4 py-3">
                <div className="h-3.5 w-36 rounded bg-harbor-tint-strong" />
                <div className="h-3.5 w-24 rounded bg-harbor-hover" />
              </div>
            ))}
          </div>
        )}

        {state.status === 'error' && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-red-200 bg-white px-4 py-3 text-xs text-harbor-ink"
          >
            <p className="text-red-700">Failed to load recent runs: {state.message}</p>
            <button
              type="button"
              onClick={onRefresh}
              className="rounded-sm font-semibold text-harbor-accent underline-offset-2 hover:underline whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
            >
              Try again
            </button>
          </div>
        )}

        {state.status === 'ready' && state.runs.length === 0 && (
          <div className="rounded-[12px] border border-harbor-border bg-white px-4 py-4 text-xs text-harbor-ink-soft">
            No runs recorded for this workflow yet.
          </div>
        )}

        {state.status === 'ready' && state.runs.length > 0 && (
          <ul className="divide-y divide-harbor-rule rounded-[12px] border border-harbor-border bg-white">
            {state.runs.map((run) => {
              const meta = RUN_STATUS_META[run.status];
              return (
                <li key={run.id}>
                  <Link
                    to={`/r/${encodeURIComponent(run.id)}`}
                    className="group flex items-center justify-between gap-4 px-4 py-2.5 text-xs transition-colors hover:bg-harbor-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-harbor-accent"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`inline-flex w-24 shrink-0 items-center gap-1.5 font-medium whitespace-nowrap ${meta.textClass}`}
                      >
                        <RunStatusIcon status={run.status} />
                        <span>{meta.label}</span>
                      </span>
                      <span className="truncate font-mono text-harbor-ink transition-colors group-hover:text-harbor-accent">
                        {run.id}
                      </span>
                      {run.isSeed && (
                        <span className="shrink-0 text-harbor-muted whitespace-nowrap">
                          · Sample
                        </span>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2.5 text-harbor-muted tabular-nums whitespace-nowrap">
                      <span>{formatRunTime(run.createdAt)}</span>
                      <ArrowRight
                        className="h-3.5 w-3.5 text-harbor-edge transition-transform group-hover:translate-x-0.5 group-hover:text-harbor-accent"
                        aria-hidden="true"
                      />
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
