import {
  Background,
  BackgroundVariant,
  MarkerType,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  reconnectEdge,
  useReactFlow,
  type Connection,
  type Edge,
  type IsValidConnection,
  type NodeMouseHandler,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  ArrowDown,
  ArrowRight,
  Maximize2,
  Minus,
  Plus,
  Redo2,
  Undo2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Graph, NodeRunStatus, NodeType, Position, ValidationIssue } from '../../types';
import { canConnect } from '../editor/graphMutations';
import { NODE_RUN_STATUS_META } from '../run/runStatusMeta';
import { NODE_TYPE_META } from './nodeMeta';
import {
  WorkflowNode,
  type FlowWorkflowNode,
  type GraphDirection,
  type ProvenanceRole,
} from './WorkflowNode';

interface WorkflowCanvasProps {
  workflowKey: string;
  graph: Graph;
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string | null) => void;
  editable?: boolean;
  issues?: ValidationIssue[];
  nodeStatuses?: ReadonlyMap<string, NodeRunStatus>;
  highlightedNodeIds?: ReadonlySet<string>;
  directSourceNodeIds?: ReadonlySet<string>;
  direction?: GraphDirection;
  onDirectionChange?: (direction: GraphDirection) => void;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  onAddNode?: (type: NodeType) => void;
  onConnectNodes?: (source: string, target: string) => void;
  onDisconnectEdge?: (edgeId: string) => void;
  onReconnectEdge?: (edgeId: string, source: string, target: string) => void;
  onDeleteNode?: (nodeId: string) => void;
  onMoveNode?: (nodeId: string, position: Position) => void;
  onNodeDragStart?: () => void;
}

const NODE_TYPES = {
  workflowNode: WorkflowNode,
};

const FIT_VIEW_OPTIONS = {
  padding: 0.16,
  maxZoom: 1.1,
};

const ZOOM_STEP = 0.15;
const ZOOM_MIN = 0.35;
const ZOOM_MAX = 1.75;

const ADD_NODE_ACTIONS: ReadonlyArray<{ type: NodeType; label: string }> = [
  { type: 'input', label: 'Input' },
  { type: 'ai', label: 'AI step' },
  { type: 'join', label: 'Join' },
  { type: 'brief', label: 'Brief' },
];

function WorkflowCanvasInner({
  workflowKey,
  graph,
  selectedNodeId,
  onSelectNode,
  editable = false,
  issues = [],
  nodeStatuses,
  highlightedNodeIds,
  directSourceNodeIds,
  direction = 'LR',
  onDirectionChange,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
  onAddNode,
  onConnectNodes,
  onDisconnectEdge,
  onReconnectEdge,
  onDeleteNode,
  onMoveNode,
  onNodeDragStart,
}: WorkflowCanvasProps) {
  const { fitView, zoomIn, zoomOut, getZoom } = useReactFlow<FlowWorkflowNode, Edge>();
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [zoomPercent, setZoomPercent] = useState(100);
  const [paletteOpen, setPaletteOpen] = useState(false);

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

  const hasProvenanceHighlight = (highlightedNodeIds?.size ?? 0) > 0;

  const nodes = useMemo<FlowWorkflowNode[]>(
    () =>
      graph.nodes.map((node) => {
        const nodeIssues = issuesByNode.get(node.id) ?? [];
        const runStatus = nodeStatuses?.get(node.id);
        let provenanceRole: ProvenanceRole | undefined;
        if (hasProvenanceHighlight) {
          if (directSourceNodeIds?.has(node.id)) {
            provenanceRole = 'direct';
          } else if (highlightedNodeIds?.has(node.id)) {
            provenanceRole = 'ancestor';
          } else {
            provenanceRole = 'dimmed';
          }
        }

        const label = node.data.label.trim().length > 0 ? node.data.label : 'Untitled node';
        const issueSuffix =
          editable && nodeIssues.length > 0
            ? `, ${nodeIssues.length} ${nodeIssues.length === 1 ? 'issue' : 'issues'}`
            : '';
        const statusSuffix = runStatus ? `, status ${NODE_RUN_STATUS_META[runStatus].label}` : '';
        const provenanceSuffix =
          provenanceRole === 'direct'
            ? ', direct source of selected brief segment'
            : provenanceRole === 'ancestor'
              ? ', upstream ancestor of selected brief segment'
              : '';

        return {
          id: node.id,
          type: 'workflowNode',
          position: node.position,
          selected: node.id === selectedNodeId,
          draggable: editable,
          connectable: editable,
          selectable: true,
          ariaLabel: `${NODE_TYPE_META[node.type].label}: ${label}${statusSuffix}${provenanceSuffix}${issueSuffix}`,
          data: {
            nodeType: node.type,
            label: node.data.label,
            editable,
            issueCount: nodeIssues.length,
            firstIssueMessage: nodeIssues[0]?.message,
            runStatus,
            provenanceRole,
            direction,
          },
        };
      }),
    [
      directSourceNodeIds,
      direction,
      editable,
      graph.nodes,
      hasProvenanceHighlight,
      highlightedNodeIds,
      issuesByNode,
      nodeStatuses,
      selectedNodeId,
    ],
  );

  const nodeLabelById = useMemo(
    () => new Map(graph.nodes.map((node) => [node.id, node.data.label.trim() || node.id])),
    [graph.nodes],
  );

  const edges = useMemo<Edge[]>(
    () =>
      graph.edges.map((edge) => {
        const isSelected = editable && edge.id === selectedEdgeId;
        const isInProvenance =
          hasProvenanceHighlight &&
          Boolean(highlightedNodeIds?.has(edge.source) && highlightedNodeIds?.has(edge.target));
        const isAdjacent =
          !hasProvenanceHighlight &&
          selectedNodeId !== null &&
          (edge.source === selectedNodeId || edge.target === selectedNodeId);
        const isEmphasized = isSelected || isInProvenance || isAdjacent;
        const strokeColor = isSelected
          ? '#c99a1e'
          : isEmphasized
            ? '#1b633e'
            : '#83937d';
        const sourceLabel = nodeLabelById.get(edge.source) ?? edge.source;
        const targetLabel = nodeLabelById.get(edge.target) ?? edge.target;

        return {
          id: edge.id,
          source: edge.source,
          target: edge.target,
          type: 'default',
          selected: isSelected,
          selectable: editable,
          focusable: editable,
          reconnectable: editable,
          animated: false,
          ariaLabel: `Connection from ${sourceLabel} to ${targetLabel}`,
          style: {
            stroke: strokeColor,
            strokeWidth: isSelected ? 2.25 : isEmphasized ? 2 : 1.5,
            opacity: hasProvenanceHighlight && !isInProvenance ? 0.35 : 1,
          },
          markerEnd: {
            type: MarkerType.Arrow,
            width: 14,
            height: 14,
            color: strokeColor,
          },
        };
      }),
    [
      editable,
      graph.edges,
      hasProvenanceHighlight,
      highlightedNodeIds,
      nodeLabelById,
      selectedEdgeId,
      selectedNodeId,
    ],
  );

  const selectedEdge = useMemo(
    () => (selectedEdgeId ? (graph.edges.find((edge) => edge.id === selectedEdgeId) ?? null) : null),
    [graph.edges, selectedEdgeId],
  );

  useEffect(() => {
    const frameId = window.requestAnimationFrame(() => {
      void fitView(FIT_VIEW_OPTIONS);
    });
    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [workflowKey, direction, fitView]);

  useEffect(() => {
    if (selectedEdgeId && !graph.edges.some((edge) => edge.id === selectedEdgeId)) {
      setSelectedEdgeId(null);
    }
  }, [graph.edges, selectedEdgeId]);

  const syncZoom = useCallback(() => {
    setZoomPercent(Math.round(getZoom() * 100));
  }, [getZoom]);

  const handleNodeClick: NodeMouseHandler<FlowWorkflowNode> = (_event, node) => {
    setSelectedEdgeId(null);
    onSelectNode(node.id);
  };

  const isValidConnection = useCallback<IsValidConnection>(
    (connection) => {
      if (!editable || !connection.source || !connection.target) {
        return false;
      }
      return canConnect(graph, connection.source, connection.target).ok;
    },
    [editable, graph],
  );

  const handleConnect = useCallback(
    (connection: Connection) => {
      if (!editable || !connection.source || !connection.target || !onConnectNodes) {
        return;
      }
      if (canConnect(graph, connection.source, connection.target).ok) {
        onConnectNodes(connection.source, connection.target);
      }
    },
    [editable, graph, onConnectNodes],
  );

  const handleReconnect = useCallback(
    (oldEdge: Edge, connection: Connection) => {
      if (!editable || !connection.source || !connection.target || !onReconnectEdge) {
        return;
      }
      if (!canConnect(graph, connection.source, connection.target).ok) {
        return;
      }
      const next = reconnectEdge(oldEdge, connection, edges);
      const updated = next.find((edge) => edge.id === oldEdge.id);
      if (updated) {
        onReconnectEdge(oldEdge.id, updated.source, updated.target);
      }
    },
    [editable, edges, graph, onReconnectEdge],
  );

  const issueCount = issues.length;

  return (
    <div
      role="region"
      aria-label="Workflow graph canvas"
      className="relative flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden rounded-2xl border border-studio-border bg-white shadow-[0_1px_2px_rgba(29,41,34,0.04),0_8px_24px_rgba(29,41,34,0.035)]"
    >
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-studio-rule px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <p className="text-[10.5px] font-semibold tracking-[0.08em] text-studio-muted uppercase">
            Stage 2 · Workflow graph
          </p>
          {editable && (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums whitespace-nowrap ${
                issueCount === 0
                  ? 'bg-studio-sage/60 text-studio-sage-ink'
                  : 'bg-red-50 text-red-700'
              }`}
            >
              {issueCount === 0 ? '0 issues' : `${issueCount} ${issueCount === 1 ? 'issue' : 'issues'}`}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {editable && onAddNode && (
            <div className="relative">
              <button
                type="button"
                aria-haspopup="true"
                aria-expanded={paletteOpen}
                onClick={() => setPaletteOpen((open) => !open)}
                className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-studio-border bg-white px-2.5 py-1 text-[11.5px] font-medium text-studio-ink transition-colors hover:bg-studio-linen focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add node
              </button>
              {paletteOpen && (
                <div
                  role="menu"
                  aria-label="Add node"
                  className="absolute right-0 z-20 mt-1.5 w-36 rounded-xl border border-studio-border bg-white p-1 shadow-[0_10px_28px_rgba(17,42,27,0.12)]"
                >
                  {ADD_NODE_ACTIONS.map((action) => (
                    <button
                      key={action.type}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onAddNode(action.type);
                        setPaletteOpen(false);
                      }}
                      className="flex w-full items-center rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-studio-ink transition-colors hover:bg-studio-linen focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-harbor-accent"
                    >
                      {action.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div
            className="flex items-center rounded-lg border border-studio-border bg-white p-0.5"
            role="group"
            aria-label="Graph direction"
            hidden={!onDirectionChange}
          >
            <button
              type="button"
              aria-pressed={direction === 'TB'}
              onClick={() => onDirectionChange?.('TB')}
              title="Top to bottom"
              className={`inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent ${
                direction === 'TB'
                  ? 'bg-studio-sage text-studio-ink'
                  : 'text-studio-muted hover:text-studio-ink'
              }`}
            >
              <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="sr-only">Top to bottom layout</span>
            </button>
            <button
              type="button"
              aria-pressed={direction === 'LR'}
              onClick={() => onDirectionChange?.('LR')}
              title="Left to right"
              className={`inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent ${
                direction === 'LR'
                  ? 'bg-studio-sage text-studio-ink'
                  : 'text-studio-muted hover:text-studio-ink'
              }`}
            >
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="sr-only">Left to right layout</span>
            </button>
          </div>
        </div>
      </div>

      <div
        className="relative min-h-0 flex-1"
        style={{
          background:
            'radial-gradient(circle at 92% 8%, rgba(223, 229, 214, 0.32) 0%, rgba(255, 255, 255, 0) 50%), #ffffff',
        }}
      >
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={NODE_TYPES}
          onNodeClick={handleNodeClick}
          onEdgeClick={(_event, edge) => {
            if (editable) {
              onSelectNode(null);
              setSelectedEdgeId(edge.id);
            }
          }}
          onPaneClick={() => {
            setSelectedEdgeId(null);
            onSelectNode(null);
          }}
          onNodesChange={(changes) => {
            for (const change of changes) {
              if (change.type === 'select' && change.selected) {
                setSelectedEdgeId(null);
                onSelectNode(change.id);
              } else if (
                editable &&
                change.type === 'position' &&
                change.position &&
                !change.dragging &&
                onMoveNode
              ) {
                onMoveNode(change.id, change.position);
              }
            }
          }}
          onEdgesChange={(changes) => {
            if (!editable) return;
            for (const change of changes) {
              if (change.type === 'select') {
                setSelectedEdgeId(change.selected ? change.id : null);
              }
            }
          }}
          onNodesDelete={(deleted) => {
            if (!editable || !onDeleteNode) return;
            for (const node of deleted) {
              onDeleteNode(node.id);
            }
          }}
          onEdgesDelete={(deleted) => {
            if (!editable || !onDisconnectEdge) return;
            for (const edge of deleted) {
              onDisconnectEdge(edge.id);
            }
          }}
          isValidConnection={isValidConnection}
          onConnect={handleConnect}
          onReconnect={handleReconnect}
          onNodeDragStart={onNodeDragStart}
          nodesDraggable={editable}
          nodesConnectable={editable}
          edgesReconnectable={editable}
          elementsSelectable={true}
          nodesFocusable={true}
          edgesFocusable={editable}
          deleteKeyCode={editable ? ['Backspace', 'Delete'] : null}
          panOnDrag={true}
          zoomOnScroll={true}
          fitView
          fitViewOptions={FIT_VIEW_OPTIONS}
          minZoom={ZOOM_MIN}
          maxZoom={ZOOM_MAX}
          onMoveEnd={syncZoom}
          proOptions={{ hideAttribution: true }}
        >
          <Background
            variant={BackgroundVariant.Lines}
            gap={28}
            lineWidth={1}
            color="rgba(71, 87, 66, 0.08)"
          />

          <Panel position="bottom-left">
            <div
              className="flex items-center gap-0.5 rounded-[11px] border border-studio-border bg-white/95 p-1 shadow-[0_10px_28px_rgba(17,42,27,0.07),0_1px_3px_rgba(17,42,27,0.04)] backdrop-blur-sm"
              role="toolbar"
              aria-label="Canvas controls"
            >
              <button
                type="button"
                onClick={() => {
                  void zoomOut({ duration: 120 });
                  window.setTimeout(syncZoom, 160);
                }}
                aria-label="Zoom out"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-studio-ink-soft transition-colors hover:bg-studio-linen hover:text-studio-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
              >
                <Minus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => {
                  void zoomIn({ duration: 120 });
                  window.setTimeout(syncZoom, 160);
                }}
                aria-label="Zoom in"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-studio-ink-soft transition-colors hover:bg-studio-linen hover:text-studio-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <span className="min-w-[46px] text-center text-[11px] font-medium text-studio-muted tabular-nums">
                {zoomPercent}%
              </span>
              <button
                type="button"
                onClick={() => {
                  void fitView(FIT_VIEW_OPTIONS);
                  window.setTimeout(syncZoom, 160);
                }}
                aria-label="Fit view"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-studio-ink-soft transition-colors hover:bg-studio-linen hover:text-studio-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
              >
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              {editable && (onUndo || onRedo) && (
                <>
                  <span aria-hidden="true" className="mx-0.5 h-5 w-px bg-studio-rule" />
                  <button
                    type="button"
                    disabled={!canUndo}
                    onClick={onUndo}
                    aria-label="Undo"
                    title="Undo (Ctrl+Z)"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-studio-ink-soft transition-colors hover:bg-studio-linen hover:text-studio-ink disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
                  >
                    <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={!canRedo}
                    onClick={onRedo}
                    aria-label="Redo"
                    title="Redo (Ctrl+Shift+Z)"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-studio-ink-soft transition-colors hover:bg-studio-linen hover:text-studio-ink disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
                  >
                    <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </>
              )}
              {editable && onAddNode && (
                <span className="ml-0.5 inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[10.5px] font-medium text-studio-muted whitespace-nowrap">
                  {direction === 'TB' ? 'Top-down' : 'Left-right'}
                </span>
              )}
            </div>
          </Panel>
        </ReactFlow>

        {editable && selectedEdgeId && onDisconnectEdge && (
          <div className="absolute right-3 bottom-3 z-10 flex items-center gap-3 rounded-xl border border-studio-border bg-white px-4 py-2 text-xs text-studio-ink-soft shadow-[0_10px_28px_rgba(17,42,27,0.07)]">
            <span>Connection selected</span>
            <button
              type="button"
              aria-label={
                selectedEdge
                  ? `Disconnect connection from ${nodeLabelById.get(selectedEdge.source) ?? selectedEdge.source} to ${nodeLabelById.get(selectedEdge.target) ?? selectedEdge.target}`
                  : 'Disconnect selected connection'
              }
              onClick={() => {
                onDisconnectEdge(selectedEdgeId);
                setSelectedEdgeId(null);
              }}
              className="rounded-sm font-semibold text-red-700 whitespace-nowrap hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
            >
              Disconnect
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export function WorkflowCanvas(props: WorkflowCanvasProps) {
  return (
    <ReactFlowProvider key={props.workflowKey}>
      <WorkflowCanvasInner {...props} />
    </ReactFlowProvider>
  );
}
