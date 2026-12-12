import type { Graph, GraphNode, NodeType, Position } from '../../types';

const ID_PREFIX: Record<NodeType, string> = {
  input: 'in',
  ai: 'ai',
  join: 'join',
  brief: 'brief',
};

const VALID_ID_PATTERN = /^[a-zA-Z0-9_-]{1,32}$/;

/**
 * Generates a unique node id containing 1–32 characters from [a-zA-Z0-9_-].
 */
export function generateNodeId(graph: Graph, type: NodeType): string {
  const existing = new Set(graph.nodes.map((node) => node.id));
  if (type === 'brief' && !existing.has('brief')) {
    return 'brief';
  }
  const prefix = ID_PREFIX[type];
  let index = 1;
  while (existing.has(`${prefix}_${index}`)) {
    index += 1;
  }
  const candidate = `${prefix}_${index}`.slice(0, 32);
  if (VALID_ID_PATTERN.test(candidate) && !existing.has(candidate)) {
    return candidate;
  }
  return `n_${Date.now().toString(36)}`.slice(0, 32);
}

function generateEdgeId(graph: Graph, source: string, target: string): string {
  const existing = new Set(graph.edges.map((edge) => edge.id));
  const base = `e_${source}__${target}`;
  if (!existing.has(base)) {
    return base;
  }
  let index = 2;
  while (existing.has(`${base}_${index}`)) {
    index += 1;
  }
  return `${base}_${index}`;
}

function nextNodePosition(graph: Graph, type: NodeType): Position {
  if (graph.nodes.length === 0) {
    return { x: 64, y: 240 };
  }

  const sameType = graph.nodes.filter((node) => node.type === type);
  let x: number;
  let y: number;

  if (sameType.length > 0) {
    const anchor = sameType[sameType.length - 1];
    x = anchor.position.x;
    y = anchor.position.y + 156;
  } else if (type === 'input') {
    const minX = Math.min(...graph.nodes.map((node) => node.position.x));
    x = Math.max(40, minX - 280);
    y = 240;
  } else if (type === 'brief') {
    const maxX = Math.max(...graph.nodes.map((node) => node.position.x));
    x = maxX + 280;
    y = 240;
  } else {
    const avgX =
      graph.nodes.reduce((sum, node) => sum + node.position.x, 0) / graph.nodes.length;
    x = Math.round(avgX);
    y = Math.max(...graph.nodes.map((node) => node.position.y)) + 156;
  }

  while (
    graph.nodes.some(
      (node) => Math.abs(node.position.x - x) < 40 && Math.abs(node.position.y - y) < 40,
    )
  ) {
    x += 36;
    y += 48;
  }

  return { x, y };
}

export function canConnect(
  graph: Graph,
  source: string,
  target: string,
): { ok: true } | { ok: false; reason: string } {
  if (source === target) {
    return { ok: false, reason: 'A node cannot connect to itself.' };
  }
  const sourceNode = graph.nodes.find((node) => node.id === source);
  const targetNode = graph.nodes.find((node) => node.id === target);
  if (!sourceNode || !targetNode) {
    return { ok: false, reason: 'Both endpoints must exist.' };
  }
  if (targetNode.type === 'input') {
    return { ok: false, reason: 'Input nodes cannot have incoming edges.' };
  }
  if (sourceNode.type === 'brief') {
    return { ok: false, reason: 'Brief node cannot have outgoing edges.' };
  }
  if (graph.edges.some((edge) => edge.source === source && edge.target === target)) {
    return { ok: false, reason: 'That connection already exists.' };
  }
  return { ok: true };
}

export function addNodeToGraph(graph: Graph, type: NodeType): { graph: Graph; node: GraphNode } {
  const id = generateNodeId(graph, type);
  const position = nextNodePosition(graph, type);
  let node: GraphNode;

  switch (type) {
    case 'input':
      node = {
        id,
        type: 'input',
        position,
        data: { label: 'New input', text: '' },
      };
      break;
    case 'ai':
      node = {
        id,
        type: 'ai',
        position,
        data: { label: 'New AI step', prompt: '', maxTokens: 300 },
      };
      break;
    case 'join':
      node = {
        id,
        type: 'join',
        position,
        data: { label: 'New join' },
      };
      break;
    case 'brief':
      node = {
        id,
        type: 'brief',
        position,
        data: { label: 'Brief', prompt: '', maxTokens: 400 },
      };
      break;
  }

  return {
    node,
    graph: {
      ...graph,
      nodes: [...graph.nodes, node],
    },
  };
}

export function deleteNodeFromGraph(graph: Graph, nodeId: string): Graph {
  return {
    ...graph,
    nodes: graph.nodes.filter((node) => node.id !== nodeId),
    edges: graph.edges.filter((edge) => edge.source !== nodeId && edge.target !== nodeId),
  };
}

export function connectNodesInGraph(graph: Graph, source: string, target: string): Graph {
  if (!canConnect(graph, source, target).ok) {
    return graph;
  }
  return {
    ...graph,
    edges: [
      ...graph.edges,
      {
        id: generateEdgeId(graph, source, target),
        source,
        target,
      },
    ],
  };
}

export function disconnectEdgeFromGraph(graph: Graph, edgeId: string): Graph {
  return {
    ...graph,
    edges: graph.edges.filter((edge) => edge.id !== edgeId),
  };
}

export function updateNodeInGraph(
  graph: Graph,
  nodeId: string,
  updater: (node: GraphNode) => GraphNode,
): Graph {
  return {
    ...graph,
    nodes: graph.nodes.map((node) => (node.id === nodeId ? updater(node) : node)),
  };
}
