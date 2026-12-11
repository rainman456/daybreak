import { z } from "zod";
import { NODE_ID_MAX } from "./limits";

export const nodeIdSchema = z
  .string()
  .min(1)
  .max(NODE_ID_MAX)
  .regex(/^[a-zA-Z0-9_-]+$/, "Node id may only contain letters, digits, '-' and '_'");

export const positionSchema = z.object({ x: z.number(), y: z.number() });

const nodeBase = { id: nodeIdSchema, position: positionSchema };

export const inputNodeSchema = z.object({
  ...nodeBase,
  type: z.literal("input"),
  data: z.object({ label: z.string(), text: z.string() }),
});

export const aiNodeSchema = z.object({
  ...nodeBase,
  type: z.literal("ai"),
  data: z.object({ label: z.string(), prompt: z.string(), maxTokens: z.number().int().optional() }),
});

export const joinNodeSchema = z.object({
  ...nodeBase,
  type: z.literal("join"),
  data: z.object({ label: z.string() }),
});

export const briefNodeSchema = z.object({
  ...nodeBase,
  type: z.literal("brief"),
  data: z.object({ label: z.string(), prompt: z.string(), maxTokens: z.number().int().optional() }),
});

export const graphNodeSchema = z.discriminatedUnion("type", [
  inputNodeSchema,
  aiNodeSchema,
  joinNodeSchema,
  briefNodeSchema,
]);

export const graphEdgeSchema = z.object({
  id: z.string().min(1),
  source: nodeIdSchema,
  target: nodeIdSchema,
});

export const graphSchema = z.object({
  version: z.literal(1),
  nodes: z.array(graphNodeSchema),
  edges: z.array(graphEdgeSchema),
});

export type NodeType = "input" | "ai" | "join" | "brief";
export type Position = z.infer<typeof positionSchema>;
export type InputNode = z.infer<typeof inputNodeSchema>;
export type AiNode = z.infer<typeof aiNodeSchema>;
export type JoinNode = z.infer<typeof joinNodeSchema>;
export type BriefNode = z.infer<typeof briefNodeSchema>;
export type GraphNode = z.infer<typeof graphNodeSchema>;
export type GraphEdge = z.infer<typeof graphEdgeSchema>;
export type Graph = z.infer<typeof graphSchema>;
