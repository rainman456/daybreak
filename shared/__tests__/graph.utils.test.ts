import type { Graph, GraphEdge, GraphNode } from "../graph.schema";
import { layoutGraph, layoutGraphTopToBottom } from "../graph.layout";
import { ancestorsOf, applyInputOverrides, provenanceChain, topoLevels, upstreamOf } from "../graph.utils";

const position = { x: 0, y: 0 };

function input(id: string, text = "hello"): GraphNode {
  return { id, type: "input", position, data: { label: id, text } };
}
function ai(id: string): GraphNode {
  return { id, type: "ai", position, data: { label: id, prompt: "Do it" } };
}
function join(id: string): GraphNode {
  return { id, type: "join", position, data: { label: id } };
}
function brief(id: string): GraphNode {
  return { id, type: "brief", position, data: { label: id, prompt: "Summarize" } };
}
function edge(id: string, source: string, target: string): GraphEdge {
  return { id, source, target };
}
function graph(nodes: GraphNode[], edges: GraphEdge[]): Graph {
  return { version: 1, nodes, edges };
}

function diamond(): Graph {
  return graph(
    [input("in1"), ai("ai_a"), ai("ai_b"), brief("brief1")],
    [
      edge("e1", "in1", "ai_a"),
      edge("e2", "in1", "ai_b"),
      edge("e3", "ai_a", "brief1"),
      edge("e4", "ai_b", "brief1"),
    ],
  );
}

test("topoLevels groups a branching and joining graph by level, sorted within a level", () => {
  expect(topoLevels(diamond())).toEqual([["in1"], ["ai_a", "ai_b"], ["brief1"]]);
});

test("topoLevels starts with all root nodes of a joining graph", () => {
  const g = graph(
    [input("in2"), input("in1"), join("join1"), brief("brief1")],
    [edge("e1", "in2", "join1"), edge("e2", "in1", "join1"), edge("e3", "join1", "brief1")],
  );
  expect(topoLevels(g)).toEqual([["in1", "in2"], ["join1"], ["brief1"]]);
});

test("upstreamOf returns direct predecessors sorted by id", () => {
  expect(upstreamOf(diamond(), "brief1")).toEqual(["ai_a", "ai_b"]);
  expect(upstreamOf(diamond(), "in1")).toEqual([]);
});

test("ancestorsOf returns all transitive predecessors", () => {
  expect(ancestorsOf(diamond(), "brief1")).toEqual(["ai_a", "ai_b", "in1"]);
});

test("provenanceChain returns the union of sources and ancestors in topological order", () => {
  expect(provenanceChain(diamond(), ["ai_b"])).toEqual(["in1", "ai_b"]);
  expect(provenanceChain(diamond(), ["brief1"])).toEqual(["in1", "ai_a", "ai_b", "brief1"]);
});

test("applyInputOverrides replaces input text and ignores non-input or unknown ids", () => {
  const original = diamond();
  const in1 = original.nodes.find((node) => node.id === "in1");
  const overridden = applyInputOverrides(original, { in1: "new text", ai_a: "nope", ghost: "nope" });

  const overriddenIn1 = overridden.nodes.find((node) => node.id === "in1");
  const overriddenAi = overridden.nodes.find((node) => node.id === "ai_a");
  expect(overriddenIn1?.type === "input" && overriddenIn1.data.text).toBe("new text");
  expect(overriddenAi?.type === "ai" && overriddenAi.data.prompt).toBe("Do it");
  expect(overridden.nodes).toHaveLength(original.nodes.length);
  expect(in1?.type === "input" && in1.data.text).toBe("hello");
});

test("layoutGraph assigns left-to-right positions by topological level", () => {
  const laidOut = layoutGraph(diamond());
  const byId = new Map(laidOut.nodes.map((node) => [node.id, node.position]));
  expect(byId.get("in1")?.x).toBe(0);
  expect(byId.get("ai_a")?.x).toBe(280);
  expect(byId.get("ai_b")?.x).toBe(280);
  expect(byId.get("brief1")?.x).toBe(560);
  expect(byId.get("ai_a")?.y).toBe(0);
  expect(byId.get("ai_b")?.y).toBe(160);
});

test("layoutGraphTopToBottom stacks topological levels vertically and centers rows", () => {
  const laidOut = layoutGraphTopToBottom(diamond());
  const byId = new Map(laidOut.nodes.map((node) => [node.id, node.position]));
  expect(byId.get("in1")?.y).toBe(0);
  expect(byId.get("ai_a")?.y).toBe(140);
  expect(byId.get("ai_b")?.y).toBe(140);
  expect(byId.get("brief1")?.y).toBe(280);
  expect(byId.get("ai_a")?.x).toBe(0);
  expect(byId.get("ai_b")?.x).toBe(260);
  expect(byId.get("in1")?.x).toBe(130);
  expect(byId.get("brief1")?.x).toBe(130);
});
