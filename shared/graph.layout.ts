import type { Graph } from "./graph.schema";
import { topoLevels } from "./graph.utils";

const LEVEL_GAP_X = 280;
const NODE_GAP_Y = 160;

export function layoutGraph(graph: Graph): Graph {
  const levels = topoLevels(graph);
  const positionById = new Map<string, { x: number; y: number }>();
  levels.forEach((level, levelIndex) => {
    level.forEach((id, index) => {
      positionById.set(id, { x: levelIndex * LEVEL_GAP_X, y: index * NODE_GAP_Y });
    });
  });

  return {
    ...graph,
    nodes: graph.nodes.map((node) => ({
      ...node,
      position: positionById.get(node.id) ?? node.position,
    })),
  };
}
