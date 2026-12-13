import { AlertCircle, PanelRightClose, PanelRightOpen, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { topoLevels, upstreamOf } from '../../graph';
import type { Graph, GraphEdge, GraphNode, NodeRun, ValidationIssue } from '../../types';
import { canConnect } from '../editor/graphMutations';
import { NodeRunSection } from '../run/NodeRunSection';
import { NODE_RUN_STATUS_META } from '../run/runStatusMeta';
import { NODE_TYPE_META } from './nodeMeta';

interface NodeInspectorProps {
  graph: Graph;
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string | null) => void;
  editable?: boolean;
  issues?: ValidationIssue[];
  nodeRunsById?: ReadonlyMap<string, NodeRun>;
  onUpdateNode?: (nodeId: string, updater: (node: GraphNode) => GraphNode) => void;
  onDeleteNode?: (nodeId: string) => void;
  onConnectNodes?: (source: string, target: string) => void;
  onDisconnectEdge?: (edgeId: string) => void;
}

export function NodeInspector({
  graph,
  selectedNodeId,
  onSelectNode,
  editable = false,
  issues = [],
  nodeRunsById,
  onUpdateNode,
  onDeleteNode,
  onConnectNodes,
  onDisconnectEdge,
}: NodeInspectorProps) {
  const [incomingDraft, setIncomingDraft] = useState('');
  const [outgoingDraft, setOutgoingDraft] = useState('');
  const [isExpanded, setIsExpanded] = useState(() => selectedNodeId !== null);

  useEffect(() => {
    setIncomingDraft('');
    setOutgoingDraft('');
    if (selectedNodeId !== null) {
      setIsExpanded(true);
    }
  }, [selectedNodeId]);

  const nodeById = useMemo(
    () => new Map<string, GraphNode>(graph.nodes.map((node) => [node.id, node])),
    [graph.nodes],
  );

  const selectedNode = selectedNodeId ? (nodeById.get(selectedNodeId) ?? null) : null;

  const directUpstream = useMemo(() => {
    if (!selectedNode) {
      return [];
    }
    return upstreamOf(graph, selectedNode.id)
      .map((id) => nodeById.get(id))
      .filter((node): node is GraphNode => node !== undefined);
  }, [graph, nodeById, selectedNode]);

  const incomingEdges = useMemo<GraphEdge[]>(
    () => (selectedNode ? graph.edges.filter((edge) => edge.target === selectedNode.id) : []),
    [graph.edges, selectedNode],
  );

  const outgoingEdges = useMemo<GraphEdge[]>(
    () => (selectedNode ? graph.edges.filter((edge) => edge.source === selectedNode.id) : []),
    [graph.edges, selectedNode],
  );

  const incomingCandidates = useMemo(() => {
    if (!editable || !selectedNode) return [];
    return graph.nodes.filter((candidate) => canConnect(graph, candidate.id, selectedNode.id).ok);
  }, [editable, graph, selectedNode]);

  const outgoingCandidates = useMemo(() => {
    if (!editable || !selectedNode) return [];
    return graph.nodes.filter((candidate) => canConnect(graph, selectedNode.id, candidate.id).ok);
  }, [editable, graph, selectedNode]);

  const orderedNodes = useMemo(
    () =>
      topoLevels(graph)
        .flat()
        .map((id) => nodeById.get(id))
        .filter((node): node is GraphNode => node !== undefined),
    [graph, nodeById],
  );

  const issuesByNode = useMemo(() => {
    const map = new Map<string, ValidationIssue[]>();
    for (const issue of issues) {
      if (!issue.nodeId) continue;
      const list = map.get(issue.nodeId) ?? [];
      list.push(issue);
      map.set(issue.nodeId, list);
    }
    return map;
  }, [issues]);

  const selectedNodeIssues = selectedNode ? (issuesByNode.get(selectedNode.id) ?? []) : [];
  const selectedNodeRun = selectedNode ? (nodeRunsById?.get(selectedNode.id) ?? null) : null;
  const graphWideIssues = useMemo(() => issues.filter((issue) => !issue.nodeId), [issues]);

  const handleMaxTokensChange = (raw: string) => {
    if (!selectedNode || !onUpdateNode) return;
    if (selectedNode.type !== 'ai' && selectedNode.type !== 'brief') return;
    const trimmed = raw.trim();
    const nextValue = trimmed === '' ? undefined : Number(trimmed);
    onUpdateNode(selectedNode.id, (node) => {
      if (node.type === 'ai') {
        return { ...node, data: { ...node.data, maxTokens: nextValue } };
      }
      if (node.type === 'brief') {
        return { ...node, data: { ...node.data, maxTokens: nextValue } };
      }
      return node;
    });
  };

  if (!isExpanded && !selectedNode) {
    return (
      <button
        type="button"
        aria-expanded={false}
        onClick={() => setIsExpanded(true)}
        className="conservatory-panel-shadow absolute top-1/2 right-3 z-10 inline-flex min-h-9 -translate-y-1/2 items-center gap-1.5 rounded-[10px] border border-studio-border bg-white px-3 py-1.5 text-xs font-semibold text-harbor-ink whitespace-nowrap tabular-nums transition-colors hover:border-harbor-accent-soft hover:bg-harbor-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent md:right-4"
      >
        <PanelRightOpen className="h-3.5 w-3.5 text-harbor-accent" aria-hidden="true" />
        <span>Inspector</span>
        {editable && issues.length > 0 && (
          <span className="text-red-700">
            · {issues.length} {issues.length === 1 ? 'issue' : 'issues'}
          </span>
        )}
      </button>
    );
  }

  return (
    <aside
      aria-label="Node configuration"
      className="max-h-[38vh] shrink-0 overflow-y-auto border-t border-studio-border bg-studio-sage md:h-full md:max-h-none md:w-[272px] md:rounded-2xl md:border lg:w-[316px]"
    >
      {selectedNode ? (
        <div className="m-3 rounded-xl border border-studio-border bg-white p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-harbor-muted">
                <span className={NODE_TYPE_META[selectedNode.type].accentTextClass}>
                  {NODE_TYPE_META[selectedNode.type].label}
                </span>
                <span aria-hidden="true" className="mx-1.5 text-harbor-border">
                  ·
                </span>
                <span className="font-mono text-harbor-muted">{selectedNode.id}</span>
              </p>
              <h2 className="mt-1 font-display text-base font-semibold tracking-[-0.015em] text-harbor-ink">
                {selectedNode.data.label.trim() || 'Untitled node'}
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-harbor-muted">
                {NODE_TYPE_META[selectedNode.type].description}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-0.5">
              {editable && onDeleteNode && (
                <button
                  type="button"
                  onClick={() => onDeleteNode(selectedNode.id)}
                  aria-label="Delete node"
                  title="Delete node"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-harbor-muted transition-colors hover:bg-red-50 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onSelectNode(null);
                  setIsExpanded(false);
                }}
                aria-label="Clear node selection"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-harbor-muted transition-colors hover:bg-harbor-hover hover:text-harbor-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {editable && selectedNodeIssues.length > 0 && (
            <div
              role="status"
              aria-live="polite"
              className="mt-5 rounded-xl border border-red-200 bg-red-50/70 px-3.5 py-3 text-xs text-red-900"
            >
              <p className="font-semibold text-red-700">
                {selectedNodeIssues.length}{' '}
                {selectedNodeIssues.length === 1 ? 'issue on this node' : 'issues on this node'}
              </p>
              <ul className="mt-1.5 space-y-1">
                {selectedNodeIssues.map((issue, index) => (
                  <li key={`${issue.code}-${index}`} className="flex items-start gap-1.5">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" aria-hidden="true" />
                    <span>{issue.message}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {selectedNodeRun && <NodeRunSection nodeRun={selectedNodeRun} />}

          {editable && onUpdateNode ? (
            <div className="mt-6 space-y-5 border-t border-harbor-rule pt-5 text-sm">
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <label htmlFor="node-label-input" className="text-xs font-medium text-harbor-ink-soft">
                    Label
                  </label>
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      selectedNode.data.label.length > 40 ? 'text-red-700' : 'text-harbor-muted'
                    }`}
                  >
                    {selectedNode.data.label.length}/40
                  </span>
                </div>
                <input
                  id="node-label-input"
                  type="text"
                  value={selectedNode.data.label}
                  onChange={(event) => {
                    const value = event.target.value;
                    onUpdateNode(selectedNode.id, (node) => ({
                      ...node,
                      data: { ...node.data, label: value },
                    }) as GraphNode);
                  }}
                  className="mt-1.5 w-full rounded-[9px] border border-harbor-border bg-white px-3 py-2 text-sm text-harbor-ink transition-colors focus:border-harbor-accent focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-harbor-accent"
                />
              </div>

              {selectedNode.type === 'input' && (
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <label htmlFor="node-text-input" className="text-xs font-medium text-harbor-ink-soft">
                      Input text
                    </label>
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        selectedNode.data.text.length > 6000 ? 'text-red-700' : 'text-harbor-muted'
                      }`}
                    >
                      {selectedNode.data.text.length.toLocaleString('en-US')}/6,000
                    </span>
                  </div>
                  <textarea
                    id="node-text-input"
                    rows={6}
                    value={selectedNode.data.text}
                    onChange={(event) => {
                      const value = event.target.value;
                      onUpdateNode(selectedNode.id, (node) =>
                        node.type === 'input'
                          ? { ...node, data: { ...node.data, text: value } }
                          : node,
                      );
                    }}
                    placeholder="Enter sample input text"
                    className="mt-1.5 w-full resize-y rounded-[9px] border border-harbor-border bg-white px-3 py-2 text-sm leading-relaxed text-harbor-ink placeholder:text-harbor-muted transition-colors focus:border-harbor-accent focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-harbor-accent"
                  />
                </div>
              )}

              {(selectedNode.type === 'ai' || selectedNode.type === 'brief') && (
                <>
                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <label htmlFor="node-prompt-input" className="text-xs font-medium text-harbor-ink-soft">
                        Prompt
                      </label>
                      <span
                        className={`font-mono text-xs tabular-nums ${
                          selectedNode.data.prompt.length > 1200 ? 'text-red-700' : 'text-harbor-muted'
                        }`}
                      >
                        {selectedNode.data.prompt.length.toLocaleString('en-US')}/1,200
                      </span>
                    </div>
                    <textarea
                      id="node-prompt-input"
                      rows={5}
                      value={selectedNode.data.prompt}
                      onChange={(event) => {
                        const value = event.target.value;
                        onUpdateNode(selectedNode.id, (node) => {
                          if (node.type === 'ai') {
                            return { ...node, data: { ...node.data, prompt: value } };
                          }
                          if (node.type === 'brief') {
                            return { ...node, data: { ...node.data, prompt: value } };
                          }
                          return node;
                        });
                      }}
                      placeholder="Describe how this step transforms its upstream text"
                      className="mt-1.5 w-full resize-y rounded-[9px] border border-harbor-border bg-white px-3 py-2 text-sm leading-relaxed text-harbor-ink placeholder:text-harbor-muted transition-colors focus:border-harbor-accent focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-harbor-accent"
                    />
                  </div>

                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <label htmlFor="node-tokens-input" className="text-xs font-medium text-harbor-ink-soft">
                        Max tokens
                      </label>
                      <span className="text-xs text-harbor-muted tabular-nums">
                        {selectedNode.type === 'ai' ? '100–800' : '300–1,200'}
                      </span>
                    </div>
                    <input
                      id="node-tokens-input"
                      type="number"
                      inputMode="numeric"
                      value={selectedNode.data.maxTokens ?? ''}
                      onChange={(event) => handleMaxTokensChange(event.target.value)}
                      placeholder="Default"
                      className="mt-1.5 w-full rounded-[9px] border border-harbor-border bg-white px-3 py-2 font-mono text-sm text-harbor-ink tabular-nums placeholder:text-harbor-muted transition-colors focus:border-harbor-accent focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-harbor-accent"
                    />
                  </div>
                </>
              )}

              {selectedNode.type !== 'input' && onConnectNodes && onDisconnectEdge && (
                <div className="space-y-2 border-t border-harbor-rule pt-5">
                  <p className="text-xs font-medium text-harbor-ink-soft">Incoming connections</p>
                  {incomingEdges.length === 0 ? (
                    <p className="text-xs text-harbor-muted">None connected.</p>
                  ) : (
                    <ul className="divide-y divide-harbor-rule rounded-[10px] border border-harbor-border">
                      {incomingEdges.map((edge) => {
                        const sourceNode = nodeById.get(edge.source);
                        const sourceLabel = sourceNode?.data.label.trim() || edge.source;
                        return (
                          <li key={edge.id} className="flex items-center justify-between gap-2 px-3 py-1.5">
                            <button
                              type="button"
                              onClick={() => onSelectNode(edge.source)}
                              className="min-w-0 flex-1 truncate rounded-sm py-1 text-left text-sm font-medium text-harbor-ink transition-colors hover:text-harbor-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
                            >
                              {sourceLabel}
                            </button>
                            <button
                              type="button"
                              onClick={() => onDisconnectEdge(edge.id)}
                              aria-label={`Disconnect incoming connection from ${sourceLabel}`}
                              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-harbor-muted transition-colors hover:bg-harbor-hover hover:text-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
                            >
                              <X className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  {incomingCandidates.length > 0 && (
                    <div className="flex items-center gap-2 pt-1">
                      <label htmlFor="add-incoming-select" className="sr-only">
                        Add incoming connection
                      </label>
                      <select
                        id="add-incoming-select"
                        value={incomingDraft}
                        onChange={(event) => setIncomingDraft(event.target.value)}
                        className="min-h-9 min-w-0 flex-1 rounded-[9px] border border-harbor-border bg-white px-2.5 py-1.5 text-xs text-harbor-ink focus:border-harbor-accent focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-harbor-accent"
                      >
                        <option value="">Connect from node…</option>
                        {incomingCandidates.map((candidate) => (
                          <option key={candidate.id} value={candidate.id}>
                            {candidate.data.label.trim() || candidate.id} ({NODE_TYPE_META[candidate.type].label})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        aria-label="Add incoming connection"
                        disabled={!incomingDraft}
                        onClick={() => {
                          if (!incomingDraft) return;
                          onConnectNodes(incomingDraft, selectedNode.id);
                          setIncomingDraft('');
                        }}
                        className="inline-flex min-h-9 shrink-0 items-center rounded-[9px] border border-harbor-border bg-white px-3 py-1.5 text-xs font-semibold text-harbor-ink whitespace-nowrap transition-colors hover:bg-harbor-hover disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
                      >
                        Connect
                      </button>
                    </div>
                  )}
                </div>
              )}

              {selectedNode.type !== 'brief' && onConnectNodes && onDisconnectEdge && (
                <div className="space-y-2 border-t border-harbor-rule pt-5">
                  <p className="text-xs font-medium text-harbor-ink-soft">Outgoing connections</p>
                  {outgoingEdges.length === 0 ? (
                    <p className="text-xs text-harbor-muted">None connected.</p>
                  ) : (
                    <ul className="divide-y divide-harbor-rule rounded-[10px] border border-harbor-border">
                      {outgoingEdges.map((edge) => {
                        const targetNode = nodeById.get(edge.target);
                        const targetLabel = targetNode?.data.label.trim() || edge.target;
                        return (
                          <li key={edge.id} className="flex items-center justify-between gap-2 px-3 py-1.5">
                            <button
                              type="button"
                              onClick={() => onSelectNode(edge.target)}
                              className="min-w-0 flex-1 truncate rounded-sm py-1 text-left text-sm font-medium text-harbor-ink transition-colors hover:text-harbor-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
                            >
                              {targetLabel}
                            </button>
                            <button
                              type="button"
                              onClick={() => onDisconnectEdge(edge.id)}
                              aria-label={`Disconnect outgoing connection to ${targetLabel}`}
                              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-harbor-muted transition-colors hover:bg-harbor-hover hover:text-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
                            >
                              <X className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  {outgoingCandidates.length > 0 && (
                    <div className="flex items-center gap-2 pt-1">
                      <label htmlFor="add-outgoing-select" className="sr-only">
                        Add outgoing connection
                      </label>
                      <select
                        id="add-outgoing-select"
                        value={outgoingDraft}
                        onChange={(event) => setOutgoingDraft(event.target.value)}
                        className="min-h-9 min-w-0 flex-1 rounded-[9px] border border-harbor-border bg-white px-2.5 py-1.5 text-xs text-harbor-ink focus:border-harbor-accent focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-harbor-accent"
                      >
                        <option value="">Connect to node…</option>
                        {outgoingCandidates.map((candidate) => (
                          <option key={candidate.id} value={candidate.id}>
                            {candidate.data.label.trim() || candidate.id} ({NODE_TYPE_META[candidate.type].label})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        aria-label="Add outgoing connection"
                        disabled={!outgoingDraft}
                        onClick={() => {
                          if (!outgoingDraft) return;
                          onConnectNodes(selectedNode.id, outgoingDraft);
                          setOutgoingDraft('');
                        }}
                        className="inline-flex min-h-9 shrink-0 items-center rounded-[9px] border border-harbor-border bg-white px-3 py-1.5 text-xs font-semibold text-harbor-ink whitespace-nowrap transition-colors hover:bg-harbor-hover disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
                      >
                        Connect
                      </button>
                    </div>
                  )}
                </div>
              )}

              {onDeleteNode && (
                <div className="border-t border-harbor-rule pt-5">
                  <p className="text-xs leading-relaxed text-harbor-muted">
                    Removing this node also removes its incoming and outgoing connections.
                  </p>
                </div>
              )}
            </div>
          ) : (
            <dl className="mt-6 space-y-5 border-t border-harbor-rule pt-5 text-sm">
              <div>
                <dt className="text-xs font-medium text-harbor-muted">Label</dt>
                <dd className="mt-1.5 font-medium text-harbor-ink">{selectedNode.data.label}</dd>
              </div>

              {selectedNode.type === 'input' && (
                <div>
                  <dt className="text-xs font-medium text-harbor-muted">Input text</dt>
                  <dd className="mt-1.5 rounded-[10px] border border-harbor-border-soft bg-harbor-wash-c px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap text-harbor-ink-soft">
                    {selectedNode.data.text || (
                      <span className="text-harbor-muted">No default text set.</span>
                    )}
                  </dd>
                </div>
              )}

              {(selectedNode.type === 'ai' || selectedNode.type === 'brief') && (
                <>
                  <div>
                    <dt className="text-xs font-medium text-harbor-muted">Prompt</dt>
                    <dd className="mt-1.5 rounded-[10px] border border-harbor-border-soft bg-harbor-wash-c px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap text-harbor-ink-soft">
                      {selectedNode.data.prompt || (
                        <span className="text-harbor-muted">No prompt configured.</span>
                      )}
                    </dd>
                  </div>

                  <div>
                    <dt className="text-xs font-medium text-harbor-muted">Max tokens</dt>
                    <dd className="mt-1.5 font-mono text-sm text-harbor-ink tabular-nums">
                      {selectedNode.data.maxTokens !== undefined
                        ? selectedNode.data.maxTokens
                        : 'Default'}
                    </dd>
                  </div>
                </>
              )}

              {selectedNode.type !== 'input' && (
                <div>
                  <dt className="text-xs font-medium text-harbor-muted">Direct upstream</dt>
                  <dd className="mt-1.5">
                    {directUpstream.length === 0 ? (
                      <span className="text-harbor-muted">None connected</span>
                    ) : (
                      <ul className="divide-y divide-harbor-rule rounded-[10px] border border-harbor-border">
                        {directUpstream.map((upstream) => (
                          <li key={upstream.id}>
                            <button
                              type="button"
                              onClick={() => onSelectNode(upstream.id)}
                              className="flex min-h-10 w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm transition-colors hover:bg-harbor-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-harbor-accent"
                            >
                              <span className="truncate font-medium text-harbor-ink">
                                {upstream.data.label}
                              </span>
                              <span className="shrink-0 text-xs text-harbor-muted whitespace-nowrap">
                                {NODE_TYPE_META[upstream.type].label}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </dd>
                </div>
              )}
            </dl>
          )}
        </div>
      ) : (
        <div className="m-3 rounded-xl border border-studio-border bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold tracking-[-0.01em] text-harbor-ink">
              Inspector
            </h2>
            <button
              type="button"
              onClick={() => setIsExpanded(false)}
              aria-label="Collapse inspector"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-harbor-muted transition-colors hover:bg-harbor-hover hover:text-harbor-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
            >
              <PanelRightClose className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-harbor-ink-soft">
            {editable
              ? 'Select a node on the canvas or choose one below to edit its settings and connections.'
              : 'Select a node on the canvas or choose one below to inspect its read-only configuration.'}
          </p>

          {editable && issues.length > 0 && (
            <section
              aria-labelledby="validation-summary-heading"
              className="mt-6 border-t border-harbor-rule pt-5"
            >
              <h3 id="validation-summary-heading" className="text-xs font-semibold text-red-700 tabular-nums">
                Validation issues ({issues.length})
              </h3>
              <ul className="mt-2 space-y-1.5 text-xs">
                {graphWideIssues.map((issue, index) => (
                  <li
                    key={`graph-${issue.code}-${index}`}
                    className="flex items-start gap-2 rounded-[10px] border border-red-200 bg-red-50/60 px-3 py-2 text-red-900"
                  >
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" aria-hidden="true" />
                    <span>{issue.message}</span>
                  </li>
                ))}
                {issues
                  .filter((issue) => Boolean(issue.nodeId))
                  .map((issue, index) => {
                    const targetNode = issue.nodeId ? nodeById.get(issue.nodeId) : undefined;
                    const label = targetNode?.data.label.trim() || issue.nodeId || 'Node';
                    return (
                      <li key={`node-${issue.nodeId}-${issue.code}-${index}`}>
                        <button
                          type="button"
                          onClick={() => issue.nodeId && onSelectNode(issue.nodeId)}
                          className="flex w-full items-start gap-2 rounded-[10px] border border-harbor-border px-3 py-2 text-left text-harbor-ink-soft transition-colors hover:border-red-300 hover:bg-red-50/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
                        >
                          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" aria-hidden="true" />
                          <span className="min-w-0">
                            <span className="font-semibold text-harbor-ink">{label}: </span>
                            {issue.message}
                          </span>
                        </button>
                      </li>
                    );
                  })}
              </ul>
            </section>
          )}

          <div className="mt-6 border-t border-harbor-rule pt-5">
            <h3 className="text-xs font-medium text-harbor-muted tabular-nums">
              Steps in execution order ({orderedNodes.length})
            </h3>
            {orderedNodes.length === 0 ? (
              <p className="mt-2 text-sm text-harbor-muted">This workflow has no nodes yet.</p>
            ) : (
              <ul className="mt-2 divide-y divide-harbor-rule">
                {orderedNodes.map((node) => {
                  const count = editable ? (issuesByNode.get(node.id)?.length ?? 0) : 0;
                  const nodeRun = nodeRunsById?.get(node.id);
                  return (
                    <li key={node.id}>
                      <button
                        type="button"
                        onClick={() => onSelectNode(node.id)}
                        className="-mx-2 flex min-h-10 w-[calc(100%+1rem)] items-center justify-between gap-3 rounded-lg px-2 py-2 text-left text-sm transition-colors hover:bg-harbor-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-harbor-accent"
                      >
                        <span className="truncate font-medium text-harbor-ink">
                          {node.data.label.trim() || 'Untitled node'}
                        </span>
                        <span className="flex shrink-0 items-center gap-2 text-xs whitespace-nowrap tabular-nums">
                          {count > 0 && (
                            <span className="text-red-700">
                              {count} {count === 1 ? 'issue' : 'issues'}
                            </span>
                          )}
                          {nodeRun && (
                            <span className={NODE_RUN_STATUS_META[nodeRun.status].textClass}>
                              {NODE_RUN_STATUS_META[nodeRun.status].label}
                            </span>
                          )}
                          <span className={NODE_TYPE_META[node.type].accentTextClass}>
                            {NODE_TYPE_META[node.type].label}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
