import type { Graph } from './types';

/**
 * Returns the deduplicated direct upstream (source) node ids feeding into `nodeId`,
 * preserving edge declaration order.
 */
export function upstreamOf(graph: Graph, nodeId: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const edge of graph.edges) {
    if (edge.target === nodeId && !seen.has(edge.source)) {
      seen.add(edge.source);
      result.push(edge.source);
    }
  }

  return result;
}

/**
 * Groups graph node ids into dependency levels from left (roots with no incoming
 * edges at index 0) to right using longest-path depth via Kahn's algorithm.
 * Any nodes belonging to a cycle are appended deterministically in a final level.
 */
export function topoLevels(graph: Graph): string[][] {
  if (graph.nodes.length === 0) {
    return [];
  }

  const nodeIds = graph.nodes.map((node) => node.id);
  const idSet = new Set(nodeIds);
  const inDegree = new Map<string, number>();
  const outgoing = new Map<string, string[]>();
  const depth = new Map<string, number>();

  for (const id of nodeIds) {
    inDegree.set(id, 0);
    outgoing.set(id, []);
    depth.set(id, 0);
  }

  for (const edge of graph.edges) {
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
    const currentDepth = depth.get(current) ?? 0;

    for (const next of outgoing.get(current) ?? []) {
      const candidate = currentDepth + 1;
      if (candidate > (depth.get(next) ?? 0)) {
        depth.set(next, candidate);
      }
      const remaining = (inDegree.get(next) ?? 1) - 1;
      inDegree.set(next, remaining);
      if (remaining === 0) {
        queue.push(next);
      }
    }
  }

  if (visited.size < nodeIds.length) {
    const maxResolved = visited.size > 0 ? Math.max(...Array.from(visited, (id) => depth.get(id) ?? 0)) : -1;
    for (const id of nodeIds) {
      if (!visited.has(id)) {
        depth.set(id, maxResolved + 1);
      }
    }
  }

  const levels: string[][] = [];
  for (const id of nodeIds) {
    const levelIndex = depth.get(id) ?? 0;
    while (levels.length <= levelIndex) {
      levels.push([]);
    }
    levels[levelIndex].push(id);
  }

  return levels;
}

/**
 * Returns all transitive ancestor node ids of `nodeId` (excluding `nodeId` itself),
 * ordered topologically.
 */
export function ancestorsOf(graph: Graph, nodeId: string): string[] {
  const idSet = new Set(graph.nodes.map((node) => node.id));
  if (!idSet.has(nodeId)) {
    return [];
  }

  const incoming = new Map<string, string[]>();
  for (const edge of graph.edges) {
    if (!idSet.has(edge.source) || !idSet.has(edge.target)) {
      continue;
    }
    const list = incoming.get(edge.target) ?? [];
    list.push(edge.source);
    incoming.set(edge.target, list);
  }

  const ancestors = new Set<string>();
  const stack = [...(incoming.get(nodeId) ?? [])];

  while (stack.length > 0) {
    const current = stack.pop()!;
    if (current === nodeId || ancestors.has(current)) {
      continue;
    }
    ancestors.add(current);
    for (const parent of incoming.get(current) ?? []) {
      if (!ancestors.has(parent)) {
        stack.push(parent);
      }
    }
  }

  return topoLevels(graph)
    .flat()
    .filter((id) => ancestors.has(id));
}

/**
 * Returns the union of valid `sources` and all their transitive ancestors,
 * ordered topologically.
 */
export function provenanceChain(graph: Graph, sources: string[]): string[] {
  const idSet = new Set(graph.nodes.map((node) => node.id));
  const included = new Set<string>();

  for (const sourceId of sources) {
    if (!idSet.has(sourceId)) {
      continue;
    }
    included.add(sourceId);
    for (const ancestorId of ancestorsOf(graph, sourceId)) {
      included.add(ancestorId);
    }
  }

  return topoLevels(graph)
    .flat()
    .filter((id) => included.has(id));
}
