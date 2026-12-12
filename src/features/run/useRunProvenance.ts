import { useMemo } from 'react';
import { provenanceChain } from '../../graph';
import type { NodeRun, NodeRunStatus, RunDetail } from '../../types';

export function useRunProvenance(run: RunDetail | null, selectedSegmentIndex: number | null) {
  const nodeRunsById = useMemo<ReadonlyMap<string, NodeRun> | undefined>(() => {
    if (!run) return undefined;
    return new Map(run.nodeRuns.map((nodeRun) => [nodeRun.nodeId, nodeRun]));
  }, [run]);

  const nodeStatuses = useMemo<ReadonlyMap<string, NodeRunStatus> | undefined>(() => {
    if (!run) return undefined;
    return new Map(run.nodeRuns.map((nodeRun) => [nodeRun.nodeId, nodeRun.status]));
  }, [run]);

  const directSourceNodeIds = useMemo<ReadonlySet<string> | undefined>(() => {
    if (!run?.brief || selectedSegmentIndex === null) return undefined;
    const segment = run.brief.segments[selectedSegmentIndex];
    if (!segment || segment.sources.length === 0) return undefined;
    return new Set(segment.sources);
  }, [run, selectedSegmentIndex]);

  const highlightedNodeIds = useMemo<ReadonlySet<string> | undefined>(() => {
    if (!run?.brief || selectedSegmentIndex === null) return undefined;
    const segment = run.brief.segments[selectedSegmentIndex];
    if (!segment || segment.sources.length === 0) return undefined;
    return new Set(provenanceChain(run.graph, segment.sources));
  }, [run, selectedSegmentIndex]);

  return {
    nodeRunsById,
    nodeStatuses,
    directSourceNodeIds,
    highlightedNodeIds,
  };
}
