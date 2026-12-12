import type { Graph, GraphEdge, GraphNode, Position } from '../types';

const START_X = 64;
const COLUMN_GAP = 300;
const ROW_GAP = 164;
const CENTER_Y = 260;

export type NodeDraft =
  | { id: string; type: 'input'; data: { label: string; text: string } }
  | { id: string; type: 'ai'; data: { label: string; prompt: string; maxTokens?: number } }
  | { id: string; type: 'join'; data: { label: string } }
  | { id: string; type: 'brief'; data: { label: string; prompt: string; maxTokens?: number } };

export function getUpstreamIds(edges: GraphEdge[], nodeId: string): string[] {
  return edges.filter((edge) => edge.target === nodeId).map((edge) => edge.source);
}

/**
 * Computes longest-path dependency level per node using Kahn's algorithm.
 * Nodes with no incoming edges sit at level 0. Any nodes caught in a cycle
 * receive a deterministic fallback level so layout and simulation never hang.
 */
export function computeDependencyLevels(
  nodeIds: string[],
  edges: GraphEdge[],
): Map<string, number> {
  const idSet = new Set(nodeIds);
  const inDegree = new Map<string, number>();
  const outgoing = new Map<string, string[]>();
  const levels = new Map<string, number>();

  for (const id of nodeIds) {
    inDegree.set(id, 0);
    outgoing.set(id, []);
    levels.set(id, 0);
  }

  for (const edge of edges) {
    if (!idSet.has(edge.source) || !idSet.has(edge.target)) {
      continue;
    }
    outgoing.get(edge.source)!.push(edge.target);
    inDegree.set(edge.target, (inDegree.get(edge.target) ?? 0) + 1);
  }

  const queue: string[] = [];
  for (const id of nodeIds) {
    if ((inDegree.get(id) ?? 0) === 0) {
      queue.push(id);
    }
  }

  const visited = new Set<string>();
  let cursor = 0;

  while (cursor < queue.length) {
    const current = queue[cursor++];
    visited.add(current);
    const currentLevel = levels.get(current) ?? 0;

    for (const next of outgoing.get(current) ?? []) {
      const candidate = currentLevel + 1;
      if (candidate > (levels.get(next) ?? 0)) {
        levels.set(next, candidate);
      }
      const remaining = (inDegree.get(next) ?? 1) - 1;
      inDegree.set(next, remaining);
      if (remaining === 0) {
        queue.push(next);
      }
    }
  }

  if (visited.size < nodeIds.length) {
    const maxResolved = Math.max(0, ...levels.values());
    for (const id of nodeIds) {
      if (!visited.has(id)) {
        levels.set(id, maxResolved + 1);
      }
    }
  }

  return levels;
}

/**
 * Places nodes left to right grouped by dependency level, vertically centered
 * within each column while preserving declaration order inside a level.
 */
export function layoutGraphByLevel(nodes: NodeDraft[], edges: GraphEdge[]): Graph {
  const levels = computeDependencyLevels(
    nodes.map((node) => node.id),
    edges,
  );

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
  })) as GraphNode[];

  return {
    version: 1,
    nodes: positionedNodes,
    edges: edges.map((edge) => ({ ...edge })),
  };
}

export function getTopologicalOrder(nodes: GraphNode[], edges: GraphEdge[]): GraphNode[] {
  const levels = computeDependencyLevels(
    nodes.map((node) => node.id),
    edges,
  );
  const indexById = new Map(nodes.map((node, index) => [node.id, index]));
  return [...nodes].sort((a, b) => {
    const levelDiff = (levels.get(a.id) ?? 0) - (levels.get(b.id) ?? 0);
    if (levelDiff !== 0) {
      return levelDiff;
    }
    return (indexById.get(a.id) ?? 0) - (indexById.get(b.id) ?? 0);
  });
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
