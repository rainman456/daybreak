import type { Graph, GraphEdge, GraphNode, NodeType, ValidationIssue } from './types';

const MAX_NODES = 8;
const MAX_EDGES = 16;
const MAX_LABEL_LENGTH = 40;
const MAX_PROMPT_LENGTH = 1200;
const MAX_INPUT_TEXT_LENGTH = 6000;
const MAX_TOTAL_INPUT_TEXT_LENGTH = 20000;
const AI_MIN_TOKENS = 100;
const AI_MAX_TOKENS = 800;
const BRIEF_MIN_TOKENS = 300;
const BRIEF_MAX_TOKENS = 1200;

const NODE_TYPE_LABELS: Record<NodeType, string> = {
  input: 'Input',
  ai: 'AI step',
  join: 'Join',
  brief: 'Brief',
};

function hasCycle(nodeIds: string[], edges: GraphEdge[]): boolean {
  const inDegree = new Map<string, number>();
  const outgoing = new Map<string, string[]>();
  const seenPairs = new Set<string>();

  for (const id of nodeIds) {
    inDegree.set(id, 0);
    outgoing.set(id, []);
  }

  for (const edge of edges) {
    if (edge.source === edge.target) {
      return true;
    }
    const pairKey = `${edge.source}\0${edge.target}`;
    if (seenPairs.has(pairKey)) {
      continue;
    }
    seenPairs.add(pairKey);
    outgoing.get(edge.source)!.push(edge.target);
    inDegree.set(edge.target, (inDegree.get(edge.target) ?? 0) + 1);
  }

  const queue: string[] = [];
  for (const id of nodeIds) {
    if ((inDegree.get(id) ?? 0) === 0) {
      queue.push(id);
    }
  }

  let visitedCount = 0;
  let cursor = 0;

  while (cursor < queue.length) {
    const current = queue[cursor++];
    visitedCount += 1;
    for (const next of outgoing.get(current) ?? []) {
      const remaining = (inDegree.get(next) ?? 1) - 1;
      inDegree.set(next, remaining);
      if (remaining === 0) {
        queue.push(next);
      }
    }
  }

  return visitedCount < nodeIds.length;
}

function nodesReachingTarget(targetId: string, edges: GraphEdge[]): Set<string> {
  const incoming = new Map<string, string[]>();
  for (const edge of edges) {
    const list = incoming.get(edge.target) ?? [];
    list.push(edge.source);
    incoming.set(edge.target, list);
  }

  const reachable = new Set<string>([targetId]);
  const stack = [targetId];

  while (stack.length > 0) {
    const current = stack.pop()!;
    for (const parent of incoming.get(current) ?? []) {
      if (!reachable.has(parent)) {
        reachable.add(parent);
        stack.push(parent);
      }
    }
  }

  return reachable;
}

/**
 * Validates a workflow graph against all structural and field constraints,
 * returning every issue discovered rather than stopping at the first error.
 */
export function validateGraph(graph: Graph): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (graph.nodes.length > MAX_NODES || graph.edges.length > MAX_EDGES) {
    const parts: string[] = [];
    if (graph.nodes.length > MAX_NODES) {
      parts.push(`${graph.nodes.length} nodes (maximum ${MAX_NODES})`);
    }
    if (graph.edges.length > MAX_EDGES) {
      parts.push(`${graph.edges.length} edges (maximum ${MAX_EDGES})`);
    }
    issues.push({
      code: 'GRAPH_TOO_LARGE',
      message: `Graph exceeds the size limit: ${parts.join(' and ')}.`,
    });
  }

  const nodeById = new Map<string, GraphNode>();
  const reportedDuplicateIds = new Set<string>();
  const uniqueNodes: GraphNode[] = [];

  for (const node of graph.nodes) {
    if (nodeById.has(node.id)) {
      if (!reportedDuplicateIds.has(node.id)) {
        reportedDuplicateIds.add(node.id);
        issues.push({
          code: 'DUPLICATE_NODE_ID',
          nodeId: node.id,
          message: `Duplicate node id "${node.id}".`,
        });
      }
    } else {
      nodeById.set(node.id, node);
      uniqueNodes.push(node);
    }
  }

  const validEdges: GraphEdge[] = [];
  const seenEdgePairs = new Set<string>();

  for (const edge of graph.edges) {
    const sourceExists = nodeById.has(edge.source);
    const targetExists = nodeById.has(edge.target);

    if (!sourceExists || !targetExists) {
      issues.push({
        code: 'UNKNOWN_EDGE_ENDPOINT',
        edgeId: edge.id,
        message: `Edge "${edge.id}" references a missing node.`,
      });
    } else {
      validEdges.push(edge);
    }

    const pairKey = `${edge.source}\0${edge.target}`;
    if (seenEdgePairs.has(pairKey)) {
      issues.push({
        code: 'DUPLICATE_EDGE',
        edgeId: edge.id,
        message: `Duplicate connection from "${edge.source}" to "${edge.target}".`,
      });
    } else {
      seenEdgePairs.add(pairKey);
    }
  }

  if (
    hasCycle(
      uniqueNodes.map((node) => node.id),
      validEdges,
    )
  ) {
    issues.push({
      code: 'CYCLE_DETECTED',
      message: 'Graph contains a cycle. Remove circular connections so runs can complete.',
    });
  }

  const inputNodes = graph.nodes.filter((node) => node.type === 'input');
  if (inputNodes.length === 0) {
    issues.push({
      code: 'NO_INPUT_NODE',
      message: 'Add at least one input node.',
    });
  }

  const briefNodes = graph.nodes.filter((node) => node.type === 'brief');
  if (briefNodes.length !== 1) {
    issues.push({
      code: 'BRIEF_COUNT_INVALID',
      message: `Graph must have exactly one brief node (currently ${briefNodes.length}).`,
    });
  }

  const incomingByNode = new Map<string, GraphEdge[]>();
  const outgoingByNode = new Map<string, GraphEdge[]>();
  for (const edge of validEdges) {
    const incoming = incomingByNode.get(edge.target) ?? [];
    incoming.push(edge);
    incomingByNode.set(edge.target, incoming);

    const outgoing = outgoingByNode.get(edge.source) ?? [];
    outgoing.push(edge);
    outgoingByNode.set(edge.source, outgoing);
  }

  for (const node of uniqueNodes) {
    const incoming = incomingByNode.get(node.id) ?? [];
    const outgoing = outgoingByNode.get(node.id) ?? [];

    if (node.type === 'brief') {
      for (const edge of outgoing) {
        issues.push({
          code: 'BRIEF_HAS_OUTGOING',
          nodeId: node.id,
          edgeId: edge.id,
          message: 'Brief node cannot have outgoing connections.',
        });
      }
    }

    if (node.type === 'input') {
      for (const edge of incoming) {
        issues.push({
          code: 'INPUT_HAS_INCOMING',
          nodeId: node.id,
          edgeId: edge.id,
          message: 'Input node cannot have incoming connections.',
        });
      }
    } else if (incoming.length === 0) {
      issues.push({
        code: 'MISSING_INCOMING',
        nodeId: node.id,
        message: `${NODE_TYPE_LABELS[node.type]} requires at least one incoming connection.`,
      });
    }
  }

  if (briefNodes.length === 1) {
    const reachable = nodesReachingTarget(briefNodes[0].id, validEdges);
    for (const node of uniqueNodes) {
      if (!reachable.has(node.id)) {
        issues.push({
          code: 'UNREACHABLE_TO_BRIEF',
          nodeId: node.id,
          message: 'Does not connect to the brief node.',
        });
      }
    }
  }

  let totalInputTextLength = 0;

  for (const node of graph.nodes) {
    if (node.data.label.trim().length === 0) {
      issues.push({
        code: 'FIELD_EMPTY',
        nodeId: node.id,
        message: 'Label is required.',
      });
    } else if (node.data.label.length > MAX_LABEL_LENGTH) {
      issues.push({
        code: 'FIELD_TOO_LONG',
        nodeId: node.id,
        message: `Label must be ${MAX_LABEL_LENGTH} characters or fewer.`,
      });
    }

    if (node.type === 'input') {
      totalInputTextLength += node.data.text.length;
      if (node.data.text.trim().length === 0) {
        issues.push({
          code: 'FIELD_EMPTY',
          nodeId: node.id,
          message: 'Input text is required.',
        });
      } else if (node.data.text.length > MAX_INPUT_TEXT_LENGTH) {
        issues.push({
          code: 'FIELD_TOO_LONG',
          nodeId: node.id,
          message: `Input text must be ${MAX_INPUT_TEXT_LENGTH.toLocaleString('en-US')} characters or fewer.`,
        });
      }
    }

    if (node.type === 'ai' || node.type === 'brief') {
      if (node.data.prompt.trim().length === 0) {
        issues.push({
          code: 'FIELD_EMPTY',
          nodeId: node.id,
          message: 'Prompt is required.',
        });
      } else if (node.data.prompt.length > MAX_PROMPT_LENGTH) {
        issues.push({
          code: 'FIELD_TOO_LONG',
          nodeId: node.id,
          message: `Prompt must be ${MAX_PROMPT_LENGTH.toLocaleString('en-US')} characters or fewer.`,
        });
      }

      if (node.data.maxTokens !== undefined) {
        const min = node.type === 'ai' ? AI_MIN_TOKENS : BRIEF_MIN_TOKENS;
        const max = node.type === 'ai' ? AI_MAX_TOKENS : BRIEF_MAX_TOKENS;
        if (
          !Number.isFinite(node.data.maxTokens) ||
          node.data.maxTokens < min ||
          node.data.maxTokens > max
        ) {
          issues.push({
            code: 'FIELD_OUT_OF_RANGE',
            nodeId: node.id,
            message: `Max tokens for ${NODE_TYPE_LABELS[node.type].toLowerCase()} must be between ${min} and ${max.toLocaleString('en-US')}.`,
          });
        }
      }
    }
  }

  if (totalInputTextLength > MAX_TOTAL_INPUT_TEXT_LENGTH) {
    issues.push({
      code: 'FIELD_TOO_LONG',
      message: `Total input text across all input nodes exceeds ${MAX_TOTAL_INPUT_TEXT_LENGTH.toLocaleString('en-US')} characters (${totalInputTextLength.toLocaleString('en-US')}).`,
    });
  }

  return issues;
}
