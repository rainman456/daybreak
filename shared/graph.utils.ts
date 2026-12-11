import type { Graph } from "./graph.schema";

function adjacency(graph: Graph): { incoming: Map<string, string[]>; outgoing: Map<string, string[]> } {
  const ids = new Set(graph.nodes.map((node) => node.id));
  const incoming = new Map<string, string[]>();
  const outgoing = new Map<string, string[]>();
  for (const id of ids) {
    incoming.set(id, []);
    outgoing.set(id, []);
  }
  for (const edge of graph.edges) {
    if (!ids.has(edge.source) || !ids.has(edge.target)) continue;
    outgoing.get(edge.source)?.push(edge.target);
    incoming.get(edge.target)?.push(edge.source);
  }
  return { incoming, outgoing };
}

export function topoLevels(graph: Graph): string[][] {
  const { incoming, outgoing } = adjacency(graph);
  const inDegree = new Map<string, number>();
  for (const node of graph.nodes) inDegree.set(node.id, incoming.get(node.id)?.length ?? 0);

  const levels: string[][] = [];
  let current = [...inDegree.entries()]
    .filter(([, degree]) => degree === 0)
    .map(([id]) => id)
    .sort();

  const processed = new Set<string>();
  while (current.length > 0) {
    levels.push(current);
    for (const id of current) processed.add(id);
    const next: string[] = [];
    for (const id of current) {
      for (const target of outgoing.get(id) ?? []) {
        const degree = (inDegree.get(target) ?? 0) - 1;
        inDegree.set(target, degree);
        if (degree === 0 && !processed.has(target) && !next.includes(target)) next.push(target);
      }
    }
    current = next.sort();
  }

  const leftovers = graph.nodes
    .map((node) => node.id)
    .filter((id) => !processed.has(id))
    .sort();
  if (leftovers.length > 0) levels.push([...new Set(leftovers)]);

  return levels;
}

export function upstreamOf(graph: Graph, nodeId: string): string[] {
  return [...new Set(graph.edges.filter((edge) => edge.target === nodeId).map((edge) => edge.source))].sort();
}

export function ancestorsOf(graph: Graph, nodeId: string): string[] {
  const seen = new Set<string>();
  const stack = [...upstreamOf(graph, nodeId)];
  while (stack.length > 0) {
    const id = stack.pop() as string;
    if (seen.has(id)) continue;
    seen.add(id);
    stack.push(...upstreamOf(graph, id));
  }
  return [...seen].sort();
}

export function provenanceChain(graph: Graph, sources: string[]): string[] {
  const known = new Set(graph.nodes.map((node) => node.id));
  const included = new Set<string>();
  for (const source of sources) {
    if (!known.has(source)) continue;
    included.add(source);
    for (const ancestor of ancestorsOf(graph, source)) included.add(ancestor);
  }
  return topoLevels(graph)
    .flat()
    .filter((id) => included.has(id));
}

export function applyInputOverrides(graph: Graph, overrides: Record<string, string>): Graph {
  return {
    ...graph,
    nodes: graph.nodes.map((node) =>
      node.type === "input" && Object.hasOwn(overrides, node.id)
        ? { ...node, data: { ...node.data, text: overrides[node.id] as string } }
        : node,
    ),
  };
}
