import { AlertTriangle, ChevronDown, FileText, XCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { provenanceChain } from '../../graph';
import type { GraphNode, NodeRun, RunDetail } from '../../types';
import { NODE_TYPE_META } from '../graph/nodeMeta';
import { NodeRunStatusIcon } from './NodeRunSection';
import { NODE_RUN_STATUS_META } from './runStatusMeta';

interface BriefTracePanelProps {
  run: RunDetail | null;
  selectedSegmentIndex: number | null;
  onSelectSegment: (index: number | null) => void;
  onSelectNode: (nodeId: string) => void;
}

export function BriefTracePanel({
  run,
  selectedSegmentIndex,
  onSelectSegment,
  onSelectNode,
}: BriefTracePanelProps) {
  const nodeById = useMemo(
    () => new Map<string, GraphNode>((run?.graph.nodes ?? []).map((node) => [node.id, node])),
    [run],
  );

  const nodeRunById = useMemo(
    () => new Map<string, NodeRun>((run?.nodeRuns ?? []).map((item) => [item.nodeId, item])),
    [run],
  );

  const segments = run?.brief?.segments ?? [];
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
    if (!run || !selectedSegment) return [];
    return provenanceChain(run.graph, selectedSegment.sources);
  }, [run, selectedSegment]);

  const problemNodeRuns = useMemo(
    () =>
      (run?.nodeRuns ?? []).filter(
        (nodeRun) => nodeRun.status === 'failed' || nodeRun.status === 'skipped',
      ),
    [run],
  );

  return (
    <aside
      aria-label="Brief and provenance trace"
      className="max-h-[60vh] shrink-0 overflow-hidden border-t border-studio-border bg-studio-sage md:h-full md:max-h-none md:w-[272px] md:rounded-2xl md:border lg:w-[316px]"
    >
      <div className="flex h-full min-h-0 flex-col">
        <div className="shrink-0 border-b border-studio-sage-ink/15 px-4 py-3">
          <p className="text-[10.5px] font-semibold tracking-[0.08em] text-studio-sage-ink uppercase">
            Stage 3 · Brief &amp; trace
          </p>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-studio-ink">
              {run ? (run.status === 'succeeded' ? 'Morning brief' : 'Run brief') : 'No run yet'}
            </h2>
            {run && (
              <span className="shrink-0 text-[10.5px] text-studio-sage-ink tabular-nums">
                {segments.length} {segments.length === 1 ? 'segment' : 'segments'}
              </span>
            )}
          </div>
          {run && (
            <p className="mt-0.5 text-[10.5px] text-studio-sage-ink tabular-nums">
              {run.status} · {run.inputTokens.toLocaleString('en-US')} in /{' '}
              {run.outputTokens.toLocaleString('en-US')} out tokens
            </p>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {!run && (
            <div className="px-4 py-6 text-xs leading-relaxed text-studio-sage-ink">
              Run this workflow to see its brief here. Each segment stays linked to the steps
              that produced it, so you can trace any line back to its sources.
            </div>
          )}

          {run && problemNodeRuns.length > 0 && (
            <section aria-label="Failed and skipped steps" className="border-b border-studio-sage-ink/15 px-4 py-3">
              <h3 className="flex items-center gap-1.5 text-[11px] font-semibold text-studio-ink">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
                Failed and skipped steps
              </h3>
              <ul className="mt-2 space-y-2">
                {problemNodeRuns.map((nodeRun) => (
                  <li
                    key={nodeRun.nodeId}
                    className="rounded-[10px] border border-studio-border bg-white/80 px-3 py-2 text-[11px]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectNode(nodeRun.nodeId)}
                        className="min-w-0 truncate rounded-sm text-left font-semibold text-studio-ink underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
                      >
                        {nodeRun.label}
                      </button>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 font-medium whitespace-nowrap ${NODE_RUN_STATUS_META[nodeRun.status].textClass}`}
                      >
                        <NodeRunStatusIcon status={nodeRun.status} />
                        {NODE_RUN_STATUS_META[nodeRun.status].label}
                      </span>
                    </div>
                    <p className="mt-1 leading-relaxed text-studio-ink-soft">
                      {nodeRun.errorMessage ?? 'No error message recorded.'}
                      {nodeRun.errorCode && (
                        <span className="ml-1 font-mono text-[10px]">{nodeRun.errorCode}</span>
                      )}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {run && !run.brief && (
            <div className="flex items-start gap-2 px-4 py-4 text-[11px] text-studio-ink-soft">
              <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" aria-hidden="true" />
              <p>
                This run did not produce a brief
                {run.errorCode ? ` (${run.errorCode})` : ''}. Fix the failed steps and run again.
              </p>
            </div>
          )}

          {segments.length > 0 && (
            <section aria-label="Brief segments">
              <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-1.5">
                <h3 className="text-[11px] font-semibold tracking-[0.02em] text-studio-sage-ink uppercase">
                  Statements
                </h3>
                {selectedSegment && (
                  <button
                    type="button"
                    onClick={() => onSelectSegment(null)}
                    className="rounded-sm text-[10.5px] font-medium text-studio-sage-ink underline-offset-2 hover:text-studio-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
                  >
                    Clear
                  </button>
                )}
              </div>
              <ol className="divide-y divide-studio-sage-ink/15">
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
                        className={`flex w-full items-start gap-2.5 px-4 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-harbor-accent ${
                          isSelected ? 'bg-studio-amber/45' : 'hover:bg-white/50'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white/80 text-[9.5px] font-semibold text-studio-sage-ink tabular-nums"
                        >
                          {index + 1}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[12px] leading-relaxed text-studio-ink">
                            {segment.text}
                          </span>
                          <span className="mt-1 flex flex-wrap gap-1">
                            {sourceLabels.length === 0 ? (
                              <span className="text-[10px] text-studio-sage-ink italic">
                                no direct sources
                              </span>
                            ) : (
                              sourceLabels.map((label, chipIndex) => (
                                <span
                                  key={`${label}-${chipIndex}`}
                                  className="inline-flex max-w-full items-center gap-1 truncate rounded-full border border-studio-sage-ink/25 bg-white/70 px-1.5 py-0.5 text-[9.5px] font-medium text-studio-sage-ink"
                                >
                                  {label}
                                </span>
                              ))
                            )}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </section>
          )}

          {selectedSegment && (
            <section
              aria-label="Provenance trace for the selected statement"
              className="border-t border-studio-sage-ink/20 bg-studio-sage-recessed/40"
            >
              <div className="flex items-baseline justify-between gap-2 px-4 pt-3 pb-1.5">
                <h3 className="text-[11px] font-semibold tracking-[0.02em] text-studio-sage-ink uppercase">
                  Provenance trace
                </h3>
                <span className="text-[10px] text-studio-sage-ink tabular-nums">
                  {chainNodeIds.length} {chainNodeIds.length === 1 ? 'node' : 'nodes'}
                </span>
              </div>

              {chainNodeIds.length === 0 ? (
                <p className="px-4 pb-3 text-[11px] text-studio-ink-soft">
                  No upstream nodes recorded for this statement.
                </p>
              ) : (
                <ol className="space-y-2 px-4 pt-1 pb-4">
                  {chainNodeIds.map((nodeId, stepIndex) => {
                    const node = nodeById.get(nodeId);
                    const nodeRun = nodeRunById.get(nodeId);
                    const label = nodeRun?.label ?? node?.data.label ?? nodeId;
                    const nodeType = nodeRun?.nodeType ?? node?.type ?? 'ai';
                    const isDirect = directSourceSet.has(nodeId);
                    return (
                      <li key={nodeId}>
                        <details className="group rounded-[10px] border border-studio-border bg-white">
                          <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-harbor-accent [&::-webkit-details-marker]:hidden">
                            <span
                              aria-hidden="true"
                              className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-studio-sage text-[9.5px] font-semibold text-studio-sage-ink tabular-nums"
                            >
                              {stepIndex + 1}
                            </span>
                            <span className="min-w-0 flex-1 truncate text-[11.5px] font-semibold text-studio-ink">
                              {label}
                            </span>
                            <span
                              className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-medium whitespace-nowrap ${
                                isDirect
                                  ? 'bg-studio-provenance/10 text-studio-provenance'
                                  : 'bg-studio-linen text-studio-sage-ink'
                              }`}
                            >
                              {isDirect ? 'direct' : 'ancestor'}
                            </span>
                            <ChevronDown
                              className="h-3 w-3 shrink-0 text-studio-sage-ink transition-transform group-open:rotate-180"
                              aria-hidden="true"
                            />
                          </summary>
                          <div className="space-y-2 border-t border-studio-rule px-3 py-2 text-[10.5px] leading-relaxed">
                            <p className="flex items-center gap-1.5 text-studio-sage-ink">
                              <FileText className="h-3 w-3 shrink-0" aria-hidden="true" />
                              {NODE_TYPE_META[nodeType].label}
                              {nodeRun && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span
                                    className={`inline-flex items-center gap-1 ${NODE_RUN_STATUS_META[nodeRun.status].textClass}`}
                                  >
                                    <NodeRunStatusIcon status={nodeRun.status} />
                                    {NODE_RUN_STATUS_META[nodeRun.status].label}
                                  </span>
                                </>
                              )}
                            </p>
                            {nodeRun ? (
                              <>
                                {nodeRun.inputText !== null && (
                                  <div>
                                    <p className="font-medium text-studio-sage-ink">Input</p>
                                    <p className="mt-0.5 max-h-24 overflow-y-auto rounded-md border border-studio-rule bg-studio-linen/60 px-2 py-1.5 whitespace-pre-wrap text-studio-ink-soft">
                                      {nodeRun.inputText || 'Empty'}
                                    </p>
                                  </div>
                                )}
                                <div>
                                  <p className="font-medium text-studio-sage-ink">Output</p>
                                  <p className="mt-0.5 max-h-28 overflow-y-auto rounded-md border border-studio-rule bg-studio-linen/60 px-2 py-1.5 whitespace-pre-wrap text-studio-ink-soft">
                                    {nodeRun.outputText !== null && nodeRun.outputText.length > 0
                                      ? nodeRun.outputText
                                      : 'No output recorded.'}
                                  </p>
                                </div>
                              </>
                            ) : (
                              <p className="text-studio-sage-ink">
                                No execution record found for this node.
                              </p>
                            )}
                            <button
                              type="button"
                              onClick={() => onSelectNode(nodeId)}
                              className="rounded-sm font-medium text-studio-provenance underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
                            >
                              Select on canvas
                            </button>
                          </div>
                        </details>
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>
          )}
        </div>
      </div>
    </aside>
  );
}
