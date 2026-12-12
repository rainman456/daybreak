import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiClientError } from '../../api';
import type { RunDetail, ValidationIssue } from '../../types';
import {
  describeError,
  extractServerValidationIssues,
  isRateLimitError,
} from '../errors/errorUtils';

export const POLL_INTERVAL_MS = 1500;
export const POLL_TIMEOUT_MS = 180_000;

export type RunnerState =
  | { phase: 'idle' }
  | { phase: 'starting' }
  | {
      phase: 'start_error';
      status?: number;
      code?: string;
      message: string;
      retryAfterSeconds?: number;
      retryAtMs?: number;
      validationIssues: ValidationIssue[];
    }
  | { phase: 'polling'; run: RunDetail; pollError: string | null }
  | { phase: 'completed'; run: RunDetail }
  | { phase: 'timed_out'; run: RunDetail };

interface UseWorkflowRunnerOptions {
  workflowKey: string;
  onRunFinished?: (run: RunDetail) => void;
}

function formatStartError(error: unknown): {
  status?: number;
  code?: string;
  message: string;
  retryAfterSeconds?: number;
  retryAtMs?: number;
  validationIssues: ValidationIssue[];
} {
  const validationIssues = extractServerValidationIssues(error);
  if (error instanceof ApiClientError) {
    const retryAfterSeconds = isRateLimitError(error)
      ? (error.retryAfterSeconds ?? 30)
      : error.retryAfterSeconds;
    const retryAtMs =
      retryAfterSeconds !== undefined ? Date.now() + retryAfterSeconds * 1000 : undefined;

    return {
      status: error.status,
      code: error.code,
      message: describeError(error, 'Unable to start workflow run.'),
      retryAfterSeconds,
      retryAtMs,
      validationIssues,
    };
  }
  return {
    message: describeError(error, 'Unable to start workflow run.'),
    validationIssues,
  };
}

export function useWorkflowRunner({ workflowKey, onRunFinished }: UseWorkflowRunnerOptions) {
  const [state, setState] = useState<RunnerState>({ phase: 'idle' });
  const sessionRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const inFlightRef = useRef(false);
  const onRunFinishedRef = useRef(onRunFinished);

  onRunFinishedRef.current = onRunFinished;

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const cancelAndReset = useCallback(() => {
    sessionRef.current += 1;
    clearTimer();
    inFlightRef.current = false;
    setState({ phase: 'idle' });
  }, [clearTimer]);

  // Reset and stop polling whenever navigating to a different workflow or unmounting.
  useEffect(() => {
    sessionRef.current += 1;
    clearTimer();
    inFlightRef.current = false;
    setState({ phase: 'idle' });

    return () => {
      sessionRef.current += 1;
      clearTimer();
      inFlightRef.current = false;
    };
  }, [workflowKey, clearTimer]);

  const startRun = useCallback(
    async (workflowId: string, inputOverrides?: Record<string, string>) => {
      if (inFlightRef.current) {
        return;
      }

      inFlightRef.current = true;
      clearTimer();
      const sessionId = ++sessionRef.current;
      setState({ phase: 'starting' });

      const hasOverrides = inputOverrides && Object.keys(inputOverrides).length > 0;
      let latestRun: RunDetail;

      try {
        latestRun = await api.createRun(
          hasOverrides ? { workflowId, inputOverrides } : { workflowId },
        );
      } catch (error) {
        if (sessionRef.current !== sessionId) return;
        inFlightRef.current = false;
        setState({ phase: 'start_error', ...formatStartError(error) });
        return;
      }

      if (sessionRef.current !== sessionId) return;

      if (latestRun.status === 'succeeded' || latestRun.status === 'failed') {
        inFlightRef.current = false;
        setState({ phase: 'completed', run: latestRun });
        onRunFinishedRef.current?.(latestRun);
        return;
      }

      const startedPollingAt = Date.now();
      setState({ phase: 'polling', run: latestRun, pollError: null });

      const scheduleNextPoll = () => {
        if (sessionRef.current !== sessionId) return;
        const remainingMs = POLL_TIMEOUT_MS - (Date.now() - startedPollingAt);
        if (remainingMs <= 0) {
          inFlightRef.current = false;
          setState({ phase: 'timed_out', run: latestRun });
          return;
        }
        timerRef.current = window.setTimeout(() => {
          void pollOnce();
        }, Math.min(POLL_INTERVAL_MS, remainingMs));
      };

      const pollOnce = async () => {
        if (sessionRef.current !== sessionId) return;

        try {
          const updated = await api.getRun(latestRun.id);
          if (sessionRef.current !== sessionId) return;
          latestRun = updated;

          if (updated.status === 'succeeded' || updated.status === 'failed') {
            inFlightRef.current = false;
            clearTimer();
            setState({ phase: 'completed', run: updated });
            onRunFinishedRef.current?.(updated);
            return;
          }

          if (Date.now() - startedPollingAt >= POLL_TIMEOUT_MS) {
            inFlightRef.current = false;
            clearTimer();
            setState({ phase: 'timed_out', run: updated });
            return;
          }

          setState({ phase: 'polling', run: updated, pollError: null });
          scheduleNextPoll();
        } catch (error) {
          if (sessionRef.current !== sessionId) return;
          if (Date.now() - startedPollingAt >= POLL_TIMEOUT_MS) {
            inFlightRef.current = false;
            clearTimer();
            setState({ phase: 'timed_out', run: latestRun });
            return;
          }
          const message = describeError(error, 'Temporary error checking run status.');
          setState({ phase: 'polling', run: latestRun, pollError: message });
          scheduleNextPoll();
        }
      };

      scheduleNextPoll();
    },
    [clearTimer],
  );

  const activeRun: RunDetail | null =
    state.phase === 'polling' || state.phase === 'completed' || state.phase === 'timed_out'
      ? state.run
      : null;

  const isRunning = state.phase === 'starting' || state.phase === 'polling';

  return {
    state,
    activeRun,
    isRunning,
    startRun,
    dismiss: cancelAndReset,
  };
}
