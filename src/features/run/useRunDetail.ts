import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiClientError } from '../../api';
import type { RunDetail } from '../../types';
import { describeError } from '../errors/errorUtils';
import { POLL_INTERVAL_MS, POLL_TIMEOUT_MS } from './useWorkflowRunner';

export type RunDetailLoadState =
  | { status: 'loading' }
  | { status: 'error'; code: string; message: string }
  | {
      status: 'ready';
      run: RunDetail;
      workflowName: string | null;
      isPolling: boolean;
      timedOut: boolean;
      pollError: string | null;
    };

export function useRunDetail(runId: string) {
  const [state, setState] = useState<RunDetailLoadState>({ status: 'loading' });
  const sessionRef = useRef(0);
  const timerRef = useRef<number | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const load = useCallback(async () => {
    clearTimer();
    const sessionId = ++sessionRef.current;
    setState({ status: 'loading' });

    let latestRun: RunDetail;
    try {
      latestRun = await api.getRun(runId);
    } catch (error) {
      if (sessionRef.current !== sessionId) return;
      if (error instanceof ApiClientError) {
        setState({
          status: 'error',
          code: error.code,
          message: describeError(error, 'Unable to load run.'),
        });
      } else {
        setState({
          status: 'error',
          code: 'UNKNOWN_ERROR',
          message: describeError(error, 'Unable to load run.'),
        });
      }
      return;
    }

    if (sessionRef.current !== sessionId) return;

    const isTerminal = latestRun.status === 'succeeded' || latestRun.status === 'failed';
    let resolvedWorkflowName: string | null = null;

    setState({
      status: 'ready',
      run: latestRun,
      workflowName: null,
      isPolling: !isTerminal,
      timedOut: false,
      pollError: null,
    });

    // Best-effort lookup for a friendly breadcrumb workflow name.
    void api
      .getWorkflow(latestRun.workflowId)
      .then((workflow) => {
        if (sessionRef.current !== sessionId) return;
        resolvedWorkflowName = workflow.name;
        setState((prev) =>
          prev.status === 'ready' ? { ...prev, workflowName: workflow.name } : prev,
        );
      })
      .catch(() => {
        // Keep displaying workflowId if the workflow lookup fails.
      });

    if (isTerminal) {
      return;
    }

    const startedPollingAt = Date.now();

    const scheduleNextPoll = () => {
      if (sessionRef.current !== sessionId) return;
      const remainingMs = POLL_TIMEOUT_MS - (Date.now() - startedPollingAt);
      if (remainingMs <= 0) {
        setState({
          status: 'ready',
          run: latestRun,
          workflowName: resolvedWorkflowName,
          isPolling: false,
          timedOut: true,
          pollError: null,
        });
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
          clearTimer();
          setState({
            status: 'ready',
            run: updated,
            workflowName: resolvedWorkflowName,
            isPolling: false,
            timedOut: false,
            pollError: null,
          });
          return;
        }

        if (Date.now() - startedPollingAt >= POLL_TIMEOUT_MS) {
          clearTimer();
          setState({
            status: 'ready',
            run: updated,
            workflowName: resolvedWorkflowName,
            isPolling: false,
            timedOut: true,
            pollError: null,
          });
          return;
        }

        setState({
          status: 'ready',
          run: updated,
          workflowName: resolvedWorkflowName,
          isPolling: true,
          timedOut: false,
          pollError: null,
        });
        scheduleNextPoll();
      } catch (error) {
        if (sessionRef.current !== sessionId) return;
        if (Date.now() - startedPollingAt >= POLL_TIMEOUT_MS) {
          clearTimer();
          setState({
            status: 'ready',
            run: latestRun,
            workflowName: resolvedWorkflowName,
            isPolling: false,
            timedOut: true,
            pollError: null,
          });
          return;
        }
        const message = describeError(error, 'Temporary error checking run status.');
        setState({
          status: 'ready',
          run: latestRun,
          workflowName: resolvedWorkflowName,
          isPolling: true,
          timedOut: false,
          pollError: message,
        });
        scheduleNextPoll();
      }
    };

    scheduleNextPoll();
  }, [runId, clearTimer]);

  useEffect(() => {
    void load();
    return () => {
      sessionRef.current += 1;
      clearTimer();
    };
  }, [load, clearTimer]);

  return { state, reload: load };
}
