import {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Connection,
  type Edge,
  type IsValidConnection,
  type NodeMouseHandler,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Graph, NodeRunStatus, Position, ValidationIssue } from '../../types';
import { canConnect } from '../editor/graphMutations';
import { NODE_RUN_STATUS_META } from '../run/runStatusMeta';
import { NODE_TYPE_META } from './nodeMeta';
import { WorkflowNode, type FlowWorkflowNode, type ProvenanceRole } from './WorkflowNode';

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
  onConnectNodes?: (source: string, target: string) => void;
  onDisconnectEdge?: (edgeId: string) => void;
  onDeleteNode?: (nodeId: string) => void;
  onMoveNode?: (nodeId: string, position: Position) => void;
}

const NODE_TYPES = {
  workflowNode: WorkflowNode,
};

const FIT_VIEW_OPTIONS = {
  padding: 0.14,
  maxZoom: 1.1,
};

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
  onConnectNodes,
  onDisconnectEdge,
  onDeleteNode,
  onMoveNode,
}: WorkflowCanvasProps) {
  const { fitView } = useReactFlow<FlowWorkflowNode, Edge>();
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);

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
          },
        };
      }),
    [
      directSourceNodeIds,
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
    () =>
      new Map(graph.nodes.map((node) => [node.id, node.data.label.trim() || node.id])),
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
        const strokeColor = isEmphasized ? '#1b633e' : '#90aa9b';
        const sourceLabel = nodeLabelById.get(edge.source) ?? edge.source;
        const targetLabel = nodeLabelById.get(edge.target) ?? edge.target;

        return {
          id: edge.id,
          source: edge.source,
          target: edge.target,
          type: 'smoothstep',
          selected: isSelected,
          selectable: editable,
          focusable: editable,
          animated: false,
          ariaLabel: `Connection from ${sourceLabel} to ${targetLabel}`,
          style: {
            stroke: strokeColor,
            strokeWidth: isSelected ? 2.5 : isEmphasized ? 2.25 : 1.5,
            opacity: hasProvenanceHighlight && !isInProvenance ? 0.35 : 1,
          },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            width: 16,
            height: 16,
            color: strokeColor,
          },
        };
      }),
    [editable, graph.edges, hasProvenanceHighlight, highlightedNodeIds, nodeLabelById, selectedEdgeId, selectedNodeId],
  );

  const selectedEdge = useMemo(
    () => (selectedEdgeId ? graph.edges.find((edge) => edge.id === selectedEdgeId) ?? null : null),
    [graph.edges, selectedEdgeId],
  );

  useEffect(() => {
    const frameId = window.requestAnimationFrame(() => {
      void fitView(FIT_VIEW_OPTIONS);
    });
    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [workflowKey, fitView]);

  useEffect(() => {
    if (selectedEdgeId && !graph.edges.some((edge) => edge.id === selectedEdgeId)) {
      setSelectedEdgeId(null);
    }
  }, [graph.edges, selectedEdgeId]);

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

  return (
    <div
      role="region"
      aria-label="Workflow graph canvas"
      className="conservatory-canvas relative h-full min-h-0 w-full flex-1 overflow-hidden md:rounded-2xl md:border md:border-harbor-border-soft"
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
        nodesDraggable={editable}
        nodesConnectable={editable}
        edgesReconnectable={false}
        elementsSelectable={true}
        nodesFocusable={true}
        edgesFocusable={editable}
        deleteKeyCode={editable ? ['Backspace', 'Delete'] : null}
        panOnDrag={true}
        zoomOnScroll={true}
        fitView
        fitViewOptions={FIT_VIEW_OPTIONS}
        minZoom={0.35}
        maxZoom={1.75}
        proOptions={{ hideAttribution: true }}
      >
        <Background
          variant={BackgroundVariant.Lines}
          gap={28}
          lineWidth={1}
          color="rgba(116, 152, 130, 0.22)"
        />
        <Controls showInteractive={false} aria-label="Canvas zoom controls" />
      </ReactFlow>

      {editable && selectedEdgeId && onDisconnectEdge && (
        <div className="conservatory-panel-shadow absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-3 rounded-xl border border-harbor-border bg-white px-4 py-2 text-xs text-harbor-ink-soft">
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
  );
}

export function WorkflowCanvas(props: WorkflowCanvasProps) {
  return (
    <ReactFlowProvider key={props.workflowKey}>
      <WorkflowCanvasInner {...props} />
    </ReactFlowProvider>
  );
}
