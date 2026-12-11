import type {
  AiNode,
  BriefNode,
  Graph,
  GraphEdge,
  GraphNode,
  InputNode,
  JoinNode,
} from "../graph.schema";
import { validateGraph, type ValidationCode } from "../graph.validate";

const position = { x: 0, y: 0 };

function inputNode(id: string, data: Partial<InputNode["data"]> = {}): InputNode {
  return { id, type: "input", position, data: { label: id, text: "hello", ...data } };
}

function aiNode(id: string, data: Partial<AiNode["data"]> = {}): AiNode {
  return { id, type: "ai", position, data: { label: id, prompt: "Do the thing", ...data } };
}

function joinNode(id: string): JoinNode {
  return { id, type: "join", position, data: { label: id } };
}

function briefNode(id: string, data: Partial<BriefNode["data"]> = {}): BriefNode {
  return { id, type: "brief", position, data: { label: id, prompt: "Write the brief", ...data } };
}

function edge(id: string, source: string, target: string): GraphEdge {
  return { id, source, target };
}

function graph(nodes: GraphNode[], edges: GraphEdge[]): Graph {
  return { version: 1, nodes, edges };
}

function codes(g: Graph): ValidationCode[] {
  return validateGraph(g).map((issue) => issue.code);
}

function validGraph(): Graph {
  return graph(
    [inputNode("in1"), aiNode("ai1"), briefNode("brief1")],
    [edge("e1", "in1", "ai1"), edge("e2", "ai1", "brief1")],
  );
}

test("a valid graph has no issues", () => {
  expect(validateGraph(validGraph())).toEqual([]);
});

const failingCases: { code: ValidationCode; build: () => Graph }[] = [
  {
    code: "GRAPH_TOO_LARGE",
    build: () =>
      graph(
        [...Array.from({ length: 8 }, (_, i) => inputNode(`in${i}`)), briefNode("brief1")],
        [edge("e1", "in0", "brief1")],
      ),
  },
  {
    code: "DUPLICATE_NODE_ID",
    build: () =>
      graph(
        [inputNode("in1"), inputNode("in1"), aiNode("ai1"), briefNode("brief1")],
        [edge("e1", "in1", "ai1"), edge("e2", "ai1", "brief1")],
      ),
  },
  {
    code: "DUPLICATE_EDGE",
    build: () =>
      graph(
        [inputNode("in1"), aiNode("ai1"), briefNode("brief1")],
        [edge("e1", "in1", "ai1"), edge("e2", "in1", "ai1"), edge("e3", "ai1", "brief1")],
      ),
  },
  {
    code: "UNKNOWN_EDGE_ENDPOINT",
    build: () =>
      graph(
        [inputNode("in1"), aiNode("ai1"), briefNode("brief1")],
        [edge("e1", "in1", "ai1"), edge("e2", "ai1", "brief1"), edge("e3", "in1", "ghost")],
      ),
  },
  {
    code: "CYCLE_DETECTED",
    build: () =>
      graph(
        [inputNode("in1"), aiNode("ai1"), briefNode("brief1")],
        [edge("e1", "in1", "ai1"), edge("e2", "ai1", "brief1"), edge("e3", "ai1", "in1")],
      ),
  },
  {
    code: "NO_INPUT_NODE",
    build: () => graph([aiNode("ai1"), briefNode("brief1")], [edge("e1", "ai1", "brief1")]),
  },
  {
    code: "BRIEF_COUNT_INVALID",
    build: () => graph([inputNode("in1"), aiNode("ai1")], [edge("e1", "in1", "ai1")]),
  },
  {
    code: "BRIEF_HAS_OUTGOING",
    build: () =>
      graph(
        [inputNode("in1"), aiNode("ai1"), briefNode("brief1"), joinNode("join1")],
        [
          edge("e1", "in1", "ai1"),
          edge("e2", "ai1", "brief1"),
          edge("e3", "brief1", "join1"),
          edge("e4", "in1", "join1"),
        ],
      ),
  },
  {
    code: "INPUT_HAS_INCOMING",
    build: () =>
      graph(
        [inputNode("in1"), aiNode("ai1"), briefNode("brief1")],
        [edge("e1", "in1", "ai1"), edge("e2", "ai1", "brief1"), edge("e3", "ai1", "in1")],
      ),
  },
  {
    code: "MISSING_INCOMING",
    build: () =>
      graph(
        [inputNode("in1"), aiNode("ai1"), briefNode("brief1"), joinNode("join1")],
        [edge("e1", "in1", "ai1"), edge("e2", "ai1", "brief1"), edge("e3", "join1", "brief1")],
      ),
  },
  {
    code: "UNREACHABLE_TO_BRIEF",
    build: () =>
      graph(
        [inputNode("in1"), aiNode("ai1"), briefNode("brief1"), joinNode("join1")],
        [
          edge("e1", "in1", "ai1"),
          edge("e2", "ai1", "brief1"),
          edge("e3", "in1", "join1"),
        ],
      ),
  },
  {
    code: "FIELD_EMPTY",
    build: () =>
      graph(
        [inputNode("in1", { text: "" }), aiNode("ai1"), briefNode("brief1")],
        [edge("e1", "in1", "ai1"), edge("e2", "ai1", "brief1")],
      ),
  },
  {
    code: "FIELD_TOO_LONG",
    build: () =>
      graph(
        [inputNode("in1"), aiNode("ai1", { label: "x".repeat(41) }), briefNode("brief1")],
        [edge("e1", "in1", "ai1"), edge("e2", "ai1", "brief1")],
      ),
  },
  {
    code: "FIELD_OUT_OF_RANGE",
    build: () =>
      graph(
        [inputNode("in1"), aiNode("ai1", { maxTokens: 50 }), briefNode("brief1")],
        [edge("e1", "in1", "ai1"), edge("e2", "ai1", "brief1")],
      ),
  },
];

for (const { code, build } of failingCases) {
  test(`reports ${code}`, () => {
    expect(codes(build())).toContain(code);
  });
}

test("returns every issue, not just the first", () => {
  const g = graph(
    [inputNode("in1", { label: "x".repeat(41), text: "" }), aiNode("ai1", { maxTokens: 9000 }), briefNode("brief1")],
    [edge("e1", "in1", "ai1"), edge("e2", "ai1", "brief1")],
  );
  const result = codes(g);
  expect(result).toEqual(
    expect.arrayContaining(["FIELD_EMPTY", "FIELD_TOO_LONG", "FIELD_OUT_OF_RANGE"]),
  );
});

test("reports total input text over the limit", () => {
  const nodes = Array.from({ length: 4 }, (_, i) => inputNode(`in${i}`, { text: "x".repeat(5500) }));
  const g = graph([...nodes, briefNode("brief1")], nodes.map((node, i) => edge(`e${i}`, node.id, "brief1")));
  const issues = validateGraph(g);
  expect(issues.some((issue) => issue.code === "FIELD_TOO_LONG" && issue.message.includes("Total input"))).toBe(
    true,
  );
});
