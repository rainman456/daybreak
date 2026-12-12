import type { Graph, GraphEdge, GraphNode, Position } from '../types';
import { topoLevels, upstreamOf } from '../graph';

const START_X = 64;
const COLUMN_GAP = 300;
const ROW_GAP = 164;
const CENTER_Y = 260;

export type NodeDraft =
  | { id: string; type: 'input'; data: { label: string; text: string } }
  | { id: string; type: 'ai'; data: { label: string; prompt: string; maxTokens?: number } }
  | { id: string; type: 'join'; data: { label: string } }
  | { id: string; type: 'brief'; data: { label: string; prompt: string; maxTokens?: number } };

function asGraph(nodes: GraphNode[], edges: GraphEdge[]): Graph {
  return { version: 1, nodes, edges };
}

export function getUpstreamIds(graph: Graph, nodeId: string): string[] {
  return upstreamOf(graph, nodeId);
}

/**
 * Maps each node id to its longest-path dependency level using the shared
 * topological layering from `shared/graph.utils`.
 */
export function computeDependencyLevels(graph: Graph): Map<string, number> {
  const levels = new Map<string, number>();
  topoLevels(graph).forEach((ids, level) => {
    for (const id of ids) {
      levels.set(id, level);
    }
  });
  return levels;
}

/**
 * Places nodes left to right grouped by dependency level, vertically centered
 * within each column while preserving declaration order inside a level.
 */
export function layoutGraphByLevel(nodes: NodeDraft[], edges: GraphEdge[]): Graph {
  const draftGraph = asGraph(
    nodes.map((node) => ({ ...node, position: { x: 0, y: 0 } })),
    edges,
  );
  const levels = computeDependencyLevels(draftGraph);

  const columns = new Map<number, string[]>();
  for (const node of nodes) {
    const level = levels.get(node.id) ?? 0;
    const bucket = columns.get(level) ?? [];
    bucket.push(node.id);
    columns.set(level, bucket);
  }

  const positions = new Map<string, Position>();
  for (const [level, bucket] of columns.entries()) {
    const totalHeight = (bucket.length - 1) * ROW_GAP;
    const startY = Math.round(CENTER_Y - totalHeight / 2);
    bucket.forEach((nodeId, rowIndex) => {
      positions.set(nodeId, {
        x: START_X + level * COLUMN_GAP,
        y: startY + rowIndex * ROW_GAP,
      });
    });
  }

  const positionedNodes: GraphNode[] = nodes.map((node) => ({
    ...node,
    position: positions.get(node.id) ?? { x: START_X, y: CENTER_Y },
  }));

  return {
    version: 1,
    nodes: positionedNodes,
    edges: edges.map((edge) => ({ ...edge })),
  };
}

export function getTopologicalOrder(nodes: GraphNode[], edges: GraphEdge[]): GraphNode[] {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  return topoLevels(asGraph(nodes, edges))
    .flat()
    .map((id) => byId.get(id))
    .filter((node): node is GraphNode => node !== undefined);
}

export function getDescendants(edges: GraphEdge[], startNodeId: string): Set<string> {
  const outgoing = new Map<string, string[]>();
  for (const edge of edges) {
    const list = outgoing.get(edge.source) ?? [];
    list.push(edge.target);
    outgoing.set(edge.source, list);
  }

  const descendants = new Set<string>();
  const stack = [...(outgoing.get(startNodeId) ?? [])];

  while (stack.length > 0) {
    const current = stack.pop()!;
    if (descendants.has(current)) {
      continue;
    }
    descendants.add(current);
    for (const next of outgoing.get(current) ?? []) {
      if (!descendants.has(next)) {
        stack.push(next);
      }
    }
  }

  return descendants;
}
