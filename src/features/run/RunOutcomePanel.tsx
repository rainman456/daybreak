import { AlertTriangle, ChevronDown, ChevronUp, XCircle } from 'lucide-react';
import { useMemo } from 'react';
import { provenanceChain, topoLevels } from '../../graph';
import type { GraphNode, NodeRun, RunDetail } from '../../types';
import { NODE_TYPE_META } from '../graph/nodeMeta';
import { NodeRunStatusIcon } from './NodeRunSection';
import { NODE_RUN_STATUS_META } from './runStatusMeta';
import { SeedRunFallback } from './SeedRunFallback';
import { ShareToSlackBox } from './ShareToSlackBox';

interface RunOutcomePanelProps {
  run: RunDetail;
  selectedSegmentIndex: number | null;
  onSelectSegment: (index: number | null) => void;
  onSelectNode: (nodeId: string) => void;
  collapsible?: boolean;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

export function RunOutcomePanel({
  run,
  selectedSegmentIndex,
  onSelectSegment,
  onSelectNode,
  collapsible = false,
  collapsed = false,
  onToggleCollapse,
}: RunOutcomePanelProps) {
  const nodeById = useMemo(
    () => new Map<string, GraphNode>(run.graph.nodes.map((node) => [node.id, node])),
    [run.graph.nodes],
  );

  const nodeRunById = useMemo(
    () => new Map<string, NodeRun>(run.nodeRuns.map((item) => [item.nodeId, item])),
    [run.nodeRuns],
  );

  const segments = run.brief?.segments ?? [];
  const selectedSegment =
    selectedSegmentIndex !== null &&
    selectedSegmentIndex >= 0 &&
    selectedSegmentIndex < segments.length
      ? segments[selectedSegmentIndex]
      : null;

  const directSourceSet = useMemo(
    () => new Set(selectedSegment?.sources ?? []),
    [selectedSegment],
  );

  const chainNodeIds = useMemo(() => {
    if (!selectedSegment) return [];
    return provenanceChain(run.graph, selectedSegment.sources);
  }, [run.graph, selectedSegment]);

  const problemNodeRuns = useMemo(() => {
    const orderedIds = topoLevels(run.graph).flat();
    const seen = new Set<string>();
    const list: NodeRun[] = [];

    for (const id of orderedIds) {
      const nodeRun = nodeRunById.get(id);
      if (nodeRun && (nodeRun.status === 'failed' || nodeRun.status === 'skipped')) {
        list.push(nodeRun);
        seen.add(id);
      }
    }
    for (const nodeRun of run.nodeRuns) {
      if (!seen.has(nodeRun.nodeId) && (nodeRun.status === 'failed' || nodeRun.status === 'skipped')) {
        list.push(nodeRun);
      }
    }
    return list;
  }, [nodeRunById, run.graph, run.nodeRuns]);

  if (run.status !== 'succeeded' && run.status !== 'failed') {
    return null;
  }

  const isFailedWithoutBrief = run.status === 'failed' && !run.brief;
  const heading = isFailedWithoutBrief ? 'Failed and skipped steps' : 'Brief';
  const countLabel = isFailedWithoutBrief
    ? `${problemNodeRuns.length} ${problemNodeRuns.length === 1 ? 'step' : 'steps'}`
    : `${segments.length} ${segments.length === 1 ? 'segment' : 'segments'}`;

  return (
    <section
      aria-labelledby="run-outcome-heading"
      className={`lg:conservatory-panel-shadow flex shrink-0 flex-col overflow-hidden border-t border-harbor-border bg-white lg:rounded-2xl lg:border ${
        collapsed ? '' : 'h-[300px] lg:h-[316px]'
      }`}
    >
      <div className="flex shrink-0 items-center justify-between gap-4 border-b border-harbor-rule px-5 py-2.5 sm:px-6">
        <div className="flex min-w-0 items-baseline gap-2.5 text-sm">
          <h2
            id="run-outcome-heading"
            className="font-display font-semibold tracking-[-0.01em] text-harbor-ink"
          >
            {heading}
          </h2>
          <span className="text-xs text-harbor-muted tabular-nums whitespace-nowrap">
            {countLabel}
          </span>
          {!isFailedWithoutBrief && !collapsed && segments.length > 0 && (
            <span className="hidden truncate text-xs text-harbor-muted sm:inline">
              · Select a segment to trace its upstream sources
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-3">
          {selectedSegment && !collapsed && (
            <button
              type="button"
              onClick={() => onSelectSegment(null)}
              className="rounded-sm text-xs font-semibold text-harbor-accent underline-offset-2 whitespace-nowrap hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
            >
              Clear selection
            </button>
          )}
          {collapsible && onToggleCollapse && (
            <button
              type="button"
              aria-expanded={!collapsed}
              onClick={onToggleCollapse}
              className="inline-flex min-h-8 items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-harbor-ink-soft whitespace-nowrap transition-colors hover:bg-harbor-hover hover:text-harbor-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
            >
              <span>{collapsed ? 'Show' : 'Hide'}</span>
              {collapsed ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      </div>

      {!collapsed && isFailedWithoutBrief && (
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6">
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50/70 px-4 py-3 text-xs text-red-900"
          >
            <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
            <div className="min-w-0 space-y-0.5">
              <p className="font-semibold text-red-800">
                No brief was generated because this run failed.
                {run.errorCode ? (
                  <span className="ml-1.5 font-mono font-normal text-red-700">
                    ({run.errorCode})
                  </span>
                ) : null}
              </p>
              {run.errorMessage && <p className="text-red-800">{run.errorMessage}</p>}
              <div className="pt-1">
                <SeedRunFallback workflowId={run.workflowId} />
              </div>
            </div>
          </div>

          {problemNodeRuns.length === 0 ? (
            <p className="mt-4 text-sm text-harbor-ink-soft">
              No individual node failures or skips were recorded.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-harbor-rule rounded-xl border border-harbor-border">
              {problemNodeRuns.map((nodeRun) => {
                const statusMeta = NODE_RUN_STATUS_META[nodeRun.status];
                return (
                  <li key={nodeRun.nodeId}>
                    <button
                      type="button"
                      onClick={() => onSelectNode(nodeRun.nodeId)}
                      className="flex w-full flex-col gap-1 px-4 py-3 text-left transition-colors hover:bg-harbor-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-harbor-accent"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-medium text-harbor-ink">
                          {nodeRun.label}
                          <span className="ml-2 text-xs font-normal text-harbor-muted">
                            {NODE_TYPE_META[nodeRun.nodeType].label}
                          </span>
                        </span>
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${statusMeta.textClass}`}
                        >
                          <NodeRunStatusIcon status={nodeRun.status} />
                          <span>{statusMeta.label}</span>
                          {nodeRun.errorCode && (
                            <span className="font-mono font-normal">· {nodeRun.errorCode}</span>
                          )}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-harbor-ink-soft">
                        {nodeRun.errorMessage ??
                          (nodeRun.status === 'skipped'
                            ? 'Skipped because an upstream step failed.'
                            : 'Step failed during execution.')}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {!collapsed && !isFailedWithoutBrief && (
        <div className="flex min-h-0 flex-1 flex-col">
          {run.brief?.provenanceDegraded && (
            <div
              role="status"
              className="flex shrink-0 items-center gap-2 border-b border-amber-200 bg-amber-50/75 px-5 py-2 text-xs text-amber-950 sm:px-6"
            >
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
              <span>
                Attribution is approximate for this run. Some segments may have incomplete source
                citations.
              </span>
            </div>
          )}

          {segments.length === 0 ? (
            <div className="flex flex-1 items-center justify-center px-6 py-8 text-sm text-harbor-ink-soft">
              No brief segments were produced for this run.
            </div>
          ) : (
            <div
              className={`grid min-h-0 flex-1 ${
                selectedSegment
                  ? 'grid-cols-1 divide-y divide-harbor-rule md:grid-cols-2 md:divide-x md:divide-y-0'
                  : 'grid-cols-1'
              }`}
            >
              <div role="region" className="min-h-0 overflow-y-auto" aria-label="Brief segments">
                <ul className="divide-y divide-harbor-rule">
                  {segments.map((segment, index) => {
                    const isSelected = index === selectedSegmentIndex;
                    const sourceLabels = segment.sources.map(
                      (sourceId) => nodeById.get(sourceId)?.data.label ?? sourceId,
                    );

                    return (
                      <li key={index}>
                        <button
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => onSelectSegment(isSelected ? null : index)}
                          className={`block w-full px-5 py-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-harbor-accent sm:px-6 ${
                            isSelected ? 'bg-harbor-tint' : 'hover:bg-harbor-hover'
                          }`}
                        >
                          <p className="text-sm leading-relaxed whitespace-pre-wrap text-harbor-ink">
                            {segment.text}
                          </p>
                          <p className="mt-1.5 text-xs text-harbor-muted">
                            {sourceLabels.length > 0 ? (
                              <>
                                <span
                                  className={isSelected ? 'font-semibold text-harbor-accent' : ''}
                                >
                                  Sources:
                                </span>{' '}
                                {sourceLabels.join(' · ')}
                              </>
                            ) : (
                              <span>No direct sources recorded</span>
                            )}
                          </p>
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {segments.length > 0 && <ShareToSlackBox run={run} />}
              </div>

              {selectedSegment && (
                <div
                  aria-label="Selected segment provenance chain"
                  className="min-h-0 overflow-y-auto bg-harbor-wash-c px-5 py-4 sm:px-6"
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="font-display text-xs font-semibold text-harbor-ink">
                      Provenance chain (topological order)
                    </h3>
                    <span className="text-xs text-harbor-muted tabular-nums whitespace-nowrap">
                      {chainNodeIds.length} {chainNodeIds.length === 1 ? 'node' : 'nodes'}
                    </span>
                  </div>

                  {chainNodeIds.length === 0 ? (
                    <p className="mt-3 text-xs text-harbor-ink-soft">
                      No upstream source nodes were recorded for this segment.
                    </p>
                  ) : (
                    <ol className="mt-3 space-y-3">
                      {chainNodeIds.map((nodeId, stepIndex) => {
                        const node = nodeById.get(nodeId);
                        const nodeRun = nodeRunById.get(nodeId);
                        const label = nodeRun?.label ?? node?.data.label ?? nodeId;
                        const nodeType = nodeRun?.nodeType ?? node?.type ?? 'ai';
                        const isDirect = directSourceSet.has(nodeId);

                        return (
                          <li
                            key={nodeId}
                            className="rounded-xl border border-harbor-border bg-white px-4 py-3 text-xs"
                          >
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => onSelectNode(nodeId)}
                                className="rounded-sm text-left font-semibold text-harbor-ink tabular-nums underline-offset-2 transition-colors hover:text-harbor-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
                              >
                                {stepIndex + 1}. {label}
                              </button>
                              <span className="text-harbor-muted whitespace-nowrap">
                                <span className={NODE_TYPE_META[nodeType].accentTextClass}>
                                  {NODE_TYPE_META[nodeType].label}
                                </span>
                                <span aria-hidden="true" className="mx-1.5 text-harbor-border">
                                  ·
                                </span>
                                <span
                                  className={isDirect ? 'font-semibold text-harbor-accent' : ''}
                                >
                                  {isDirect ? 'Direct source' : 'Ancestor'}
                                </span>
                              </span>
                            </div>

                            {nodeRun ? (
                              <div className="mt-2.5 space-y-2.5">
                                {nodeRun.inputText !== null && (
                                  <div>
                                    <p className="font-medium text-harbor-muted">Input</p>
                                    <p className="mt-1 max-h-28 overflow-y-auto rounded-lg border border-harbor-border-soft bg-harbor-wash-c px-2.5 py-2 leading-relaxed whitespace-pre-wrap text-harbor-ink-soft">
                                      {nodeRun.inputText || 'Empty'}
                                    </p>
                                  </div>
                                )}
                                <div>
                                  <p className="font-medium text-harbor-muted">Output</p>
                                  <p className="mt-1 max-h-32 overflow-y-auto rounded-lg border border-harbor-border-soft bg-harbor-wash-c px-2.5 py-2 leading-relaxed whitespace-pre-wrap text-harbor-ink-soft">
                                    {nodeRun.outputText !== null && nodeRun.outputText.length > 0
                                      ? nodeRun.outputText
                                      : 'No output text recorded.'}
                                  </p>
                                </div>
                              </div>
                            ) : (
                              <p className="mt-2 text-harbor-muted">
                                No execution record found for this node.
                              </p>
                            )}
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
