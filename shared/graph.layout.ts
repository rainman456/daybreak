import type { Graph } from "./graph.schema";
import { topoLevels } from "./graph.utils";

const LEVEL_GAP_X = 280;
const NODE_GAP_Y = 160;
const LEVEL_GAP_Y = 140;
const NODE_GAP_X = 260;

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

/**
 * Vertical (top-to-bottom) variant of `layoutGraph`: each topological level is a
 * row, nodes inside a row spread horizontally. Used when the canvas is in
 * top-to-bottom direction and the graph has to be re-laid out.
 */
export function layoutGraphTopToBottom(graph: Graph): Graph {
  const levels = topoLevels(graph);
  const positionById = new Map<string, { x: number; y: number }>();
  const widestLevel = Math.max(...levels.map((level) => level.length), 1);
  levels.forEach((level, levelIndex) => {
    const rowWidth = (level.length - 1) * NODE_GAP_X;
    const offset = ((widestLevel - 1) * NODE_GAP_X - rowWidth) / 2;
    level.forEach((id, index) => {
      positionById.set(id, { x: offset + index * NODE_GAP_X, y: levelIndex * LEVEL_GAP_Y });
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

