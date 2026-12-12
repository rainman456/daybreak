import type { NodeRunStatus, RunStatus } from '../../types';

export interface StatusMeta {
  label: string;
  textClass: string;
}

export const NODE_RUN_STATUS_META: Record<NodeRunStatus, StatusMeta> = {
  pending: {
    label: 'Pending',
    textClass: 'text-harbor-muted',
  },
  running: {
    label: 'Running',
    textClass: 'text-harbor-accent',
  },
  succeeded: {
    label: 'Succeeded',
    textClass: 'text-green-800',
  },
  failed: {
    label: 'Failed',
    textClass: 'text-red-700',
  },
  skipped: {
    label: 'Skipped',
    textClass: 'text-amber-800',
  },
};

export const RUN_STATUS_META: Record<RunStatus, StatusMeta> = {
  queued: {
    label: 'Queued',
    textClass: 'text-harbor-ink-soft',
  },
  running: {
    label: 'Running',
    textClass: 'text-harbor-accent',
  },
  succeeded: {
    label: 'Succeeded',
    textClass: 'text-green-800',
  },
  failed: {
    label: 'Failed',
    textClass: 'text-red-700',
  },
};

export function isTerminalNodeStatus(status: NodeRunStatus): boolean {
  return status === 'succeeded' || status === 'failed' || status === 'skipped';
}
