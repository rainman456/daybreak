import {
  AI_MAX_TOKENS_MAX,
  AI_MAX_TOKENS_MIN,
  BRIEF_MAX_TOKENS_MAX,
  BRIEF_MAX_TOKENS_MIN,
  INPUT_TEXT_MAX,
  LABEL_MAX,
  MAX_EDGES,
  MAX_NODES,
  PROMPT_MAX,
  TOTAL_INPUT_CHARS_MAX,
} from "./limits";
import type { Graph, GraphNode } from "./graph.schema";

export type ValidationCode =
  | "GRAPH_TOO_LARGE"
  | "DUPLICATE_NODE_ID"
  | "DUPLICATE_EDGE"
  | "UNKNOWN_EDGE_ENDPOINT"
  | "CYCLE_DETECTED"
  | "NO_INPUT_NODE"
  | "BRIEF_COUNT_INVALID"
  | "BRIEF_HAS_OUTGOING"
  | "INPUT_HAS_INCOMING"
  | "MISSING_INCOMING"
  | "UNREACHABLE_TO_BRIEF"
  | "FIELD_EMPTY"
  | "FIELD_TOO_LONG"
  | "FIELD_OUT_OF_RANGE";

export interface ValidationIssue {
  code: ValidationCode;
  message: string;
  nodeId?: string;
  edgeId?: string;
}

function nodeLabel(node: GraphNode): string {
  return node.data.label;
}

export function validateGraph(graph: Graph): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const { nodes, edges } = graph;
  const nodeById = new Map(nodes.map((node) => [node.id, node]));

  if (nodes.length > MAX_NODES || edges.length > MAX_EDGES) {
    issues.push({
      code: "GRAPH_TOO_LARGE",
      message: `Graph has ${nodes.length} nodes and ${edges.length} edges; the limit is ${MAX_NODES} nodes and ${MAX_EDGES} edges.`,
    });
  }

  const seenNodeIds = new Set<string>();
  for (const node of nodes) {
    if (seenNodeIds.has(node.id)) {
      issues.push({
        code: "DUPLICATE_NODE_ID",
        message: `Node id "${node.id}" is used more than once.`,
        nodeId: node.id,
      });
    }
    seenNodeIds.add(node.id);
  }

  const seenEdgePairs = new Set<string>();
  for (const edge of edges) {
    const pair = `${edge.source} -> ${edge.target}`;
    if (seenEdgePairs.has(pair)) {
      issues.push({
        code: "DUPLICATE_EDGE",
        message: `There is more than one edge from "${edge.source}" to "${edge.target}".`,
        edgeId: edge.id,
      });
    }
    seenEdgePairs.add(pair);
  }

  for (const edge of edges) {
    if (!nodeById.has(edge.source) || !nodeById.has(edge.target)) {
      issues.push({
        code: "UNKNOWN_EDGE_ENDPOINT",
        message: `Edge "${edge.id}" references a node that does not exist.`,
        edgeId: edge.id,
      });
    }
  }

  const validEdges = edges.filter(
    (edge) => nodeById.has(edge.source) && nodeById.has(edge.target),
  );
  const adjacency = new Map<string, string[]>();
  const incoming = new Map<string, string[]>();
  for (const node of nodes) {
    adjacency.set(node.id, []);
    incoming.set(node.id, []);
  }
  for (const edge of validEdges) {
    adjacency.get(edge.source)?.push(edge.target);
    incoming.get(edge.target)?.push(edge.source);
  }

  const inDegree = new Map<string, number>();
  for (const node of nodes) inDegree.set(node.id, incoming.get(node.id)?.length ?? 0);
  const queue = [...nodeById.keys()].filter((id) => (inDegree.get(id) ?? 0) === 0);
  let visited = 0;
  while (queue.length > 0) {
    const id = queue.shift() as string;
    visited += 1;
    for (const target of adjacency.get(id) ?? []) {
      const next = (inDegree.get(target) ?? 0) - 1;
      inDegree.set(target, next);
      if (next === 0) queue.push(target);
    }
  }
  if (visited < nodeById.size) {
    issues.push({ code: "CYCLE_DETECTED", message: "Graph contains a cycle." });
  }

  if (!nodes.some((node) => node.type === "input")) {
    issues.push({ code: "NO_INPUT_NODE", message: "Graph needs at least one input node." });
  }

  const briefNodes = nodes.filter((node) => node.type === "brief");
  if (briefNodes.length !== 1) {
    issues.push({
      code: "BRIEF_COUNT_INVALID",
      message: `Graph needs exactly one brief node, found ${briefNodes.length}.`,
    });
  }

  for (const node of nodes) {
    const outgoing = adjacency.get(node.id) ?? [];
    const incomingIds = incoming.get(node.id) ?? [];
    if (node.type === "brief" && outgoing.length > 0) {
      issues.push({
        code: "BRIEF_HAS_OUTGOING",
        message: `Brief node "${node.id}" must not have outgoing edges.`,
        nodeId: node.id,
      });
    }
    if (node.type === "input" && incomingIds.length > 0) {
      issues.push({
        code: "INPUT_HAS_INCOMING",
        message: `Input node "${node.id}" must not have incoming edges.`,
        nodeId: node.id,
      });
    }
    if (node.type !== "input" && incomingIds.length === 0) {
      issues.push({
        code: "MISSING_INCOMING",
        message: `Node "${node.id}" has no incoming edge.`,
        nodeId: node.id,
      });
    }
  }

  if (briefNodes.length === 1) {
    const briefId = briefNodes[0].id;
    const reachesBrief = new Set<string>([briefId]);
    const stack = [briefId];
    while (stack.length > 0) {
      const id = stack.pop() as string;
      for (const source of incoming.get(id) ?? []) {
        if (!reachesBrief.has(source)) {
          reachesBrief.add(source);
          stack.push(source);
        }
      }
    }
    for (const node of nodes) {
      if (!reachesBrief.has(node.id)) {
        issues.push({
          code: "UNREACHABLE_TO_BRIEF",
          message: `Node "${node.id}" has no path to the brief node.`,
          nodeId: node.id,
        });
      }
    }
  }

  let totalInputChars = 0;
  for (const node of nodes) {
    if (node.type === "input") totalInputChars += node.data.text.length;
  }

  for (const node of nodes) {
    const label = nodeLabel(node);
    if (label.trim().length === 0) {
      issues.push({
        code: "FIELD_EMPTY",
        message: `Node "${node.id}" has an empty label.`,
        nodeId: node.id,
      });
    }
    if (label.length > LABEL_MAX) {
      issues.push({
        code: "FIELD_TOO_LONG",
        message: `Node "${node.id}" label is longer than ${LABEL_MAX} characters.`,
        nodeId: node.id,
      });
    }

    if (node.type === "input") {
      if (node.data.text.trim().length === 0) {
        issues.push({
          code: "FIELD_EMPTY",
          message: `Input node "${node.id}" has empty text.`,
          nodeId: node.id,
        });
      }
      if (node.data.text.length > INPUT_TEXT_MAX) {
        issues.push({
          code: "FIELD_TOO_LONG",
          message: `Input node "${node.id}" text is longer than ${INPUT_TEXT_MAX} characters.`,
          nodeId: node.id,
        });
      }
    }

    if (node.type === "ai" || node.type === "brief") {
      if (node.data.prompt.trim().length === 0) {
        issues.push({
          code: "FIELD_EMPTY",
          message: `Node "${node.id}" has an empty prompt.`,
          nodeId: node.id,
        });
      }
      if (node.data.prompt.length > PROMPT_MAX) {
        issues.push({
          code: "FIELD_TOO_LONG",
          message: `Node "${node.id}" prompt is longer than ${PROMPT_MAX} characters.`,
          nodeId: node.id,
        });
      }
      if (node.data.maxTokens !== undefined) {
        const [min, max] =
          node.type === "ai"
            ? [AI_MAX_TOKENS_MIN, AI_MAX_TOKENS_MAX]
            : [BRIEF_MAX_TOKENS_MIN, BRIEF_MAX_TOKENS_MAX];
        if (node.data.maxTokens < min || node.data.maxTokens > max) {
          issues.push({
            code: "FIELD_OUT_OF_RANGE",
            message: `Node "${node.id}" maxTokens must be between ${min} and ${max}.`,
            nodeId: node.id,
          });
        }
      }
    }
  }

  if (totalInputChars > TOTAL_INPUT_CHARS_MAX) {
    issues.push({
      code: "FIELD_TOO_LONG",
      message: `Total input text is ${totalInputChars} characters; the limit is ${TOTAL_INPUT_CHARS_MAX}.`,
    });
  }

  return issues;
}
