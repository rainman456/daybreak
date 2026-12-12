import { Loader2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api';
import type { RunSummary } from '../../types';
import { describeError } from '../errors/errorUtils';

type SeedLookupState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; seedRun: RunSummary | null };

interface SeedRunFallbackProps {
  workflowId: string;
}

export function SeedRunFallback({ workflowId }: SeedRunFallbackProps) {
  const [state, setState] = useState<SeedLookupState>({ status: 'loading' });

  const loadSeed = useCallback(
    async (signal?: { cancelled: boolean }) => {
      setState({ status: 'loading' });
      try {
        const runs = await api.listRuns(workflowId, { seedOnly: true, limit: 1 });
        const seedRun = runs.find((run) => run.isSeed) ?? null;
        if (!signal?.cancelled) {
          setState({ status: 'ready', seedRun });
        }
      } catch (error) {
        if (!signal?.cancelled) {
          setState({
            status: 'error',
            message: describeError(error, 'Unable to check for a saved demo run.'),
          });
        }
      }
    },
    [workflowId],
  );

  useEffect(() => {
    const signal = { cancelled: false };
    void loadSeed(signal);
    return () => {
      signal.cancelled = true;
    };
  }, [loadSeed]);

  if (state.status === 'loading') {
    return (
      <span
        role="status"
        aria-live="polite"
        className="inline-flex items-center gap-1.5 text-xs text-harbor-ink-soft"
      >
        <Loader2
          className="h-3 w-3 shrink-0 animate-spin text-harbor-accent motion-reduce:animate-none"
          aria-hidden="true"
        />
        <span>Checking for saved run…</span>
      </span>
    );
  }

  if (state.status === 'error') {
    return (
      <span className="inline-flex flex-wrap items-center gap-1.5 text-xs text-harbor-ink-soft">
        <span>{state.message}</span>
        <button
          type="button"
          onClick={() => void loadSeed()}
          className="rounded-sm font-semibold text-harbor-ink underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
        >
          Retry
        </button>
      </span>
    );
  }

  if (!state.seedRun) {
    return (
      <span className="text-xs text-harbor-ink-soft">
        No saved demo run is available for this workflow.
      </span>
    );
  }

  return (
    <span className="text-xs text-harbor-ink-soft">
      Saved demo run available:{' '}
      <Link
        to={`/r/${encodeURIComponent(state.seedRun.id)}`}
        className="rounded-sm font-semibold text-harbor-accent underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
      >
        Open saved run <span className="font-mono">({state.seedRun.id})</span>
      </Link>
    </span>
  );
}
