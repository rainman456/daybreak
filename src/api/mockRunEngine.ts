import type { Brief, BriefSegment, Graph, GraphNode, NodeRun, RunDetail } from '../types';
import {
  computeDependencyLevels,
  getDescendants,
  getTopologicalOrder,
  getUpstreamIds,
} from './mockGraphUtils';

const DEMO_MODEL = 'demo-model';
const QUEUED_HOLD_MS = 500;

export interface RunTriggers {
  shouldFail: boolean;
  rateLimited: boolean;
  runsDisabled: boolean;
  degradeProvenance: boolean;
  networkError: boolean;
  emptyBrief: boolean;
  stallForever: boolean;
  serverValidationNodeId: string | null;
}

export interface SimulatedRunRecord {
  id: string;
  workflowId: string;
  createdAtMs: number;
  createdSeq: number;
  graph: Graph;
  degradeProvenance: boolean;
  stallForever: boolean;
  failNodeId: string | null;
  levels: Map<string, number>;
  levelCount: number;
  totalExecutionMs: number;
  computedOutputs: Map<string, string>;
  computedInputs: Map<string, string | null>;
  computedTokens: Map<string, { input: number; output: number }>;
  computedBrief: Brief;
}

export function detectRunTriggers(graph: Graph): RunTriggers {
  let shouldFail = false;
  let rateLimited = false;
  let runsDisabled = false;
  let degradeProvenance = false;
  let networkError = false;
  let emptyBrief = false;
  let stallForever = false;
  let serverValidationNodeId: string | null = null;

  for (const node of graph.nodes) {
    if (node.type !== 'input') {
      continue;
    }
    const text = node.data.text;
    if (text.includes('FAIL')) shouldFail = true;
    if (text.includes('LIMIT')) rateLimited = true;
    if (text.includes('DISABLED')) runsDisabled = true;
    if (text.includes('DEGRADE')) degradeProvenance = true;
    if (text.includes('NETWORK')) networkError = true;
    if (text.includes('EMPTY_BRIEF')) emptyBrief = true;
    if (text.includes('MOCK_TIMEOUT')) stallForever = true;
    if (text.includes('SERVER_VALIDATION') && serverValidationNodeId === null) {
      serverValidationNodeId = node.id;
    }
  }

  return {
    shouldFail,
    rateLimited,
    runsDisabled,
    degradeProvenance,
    networkError,
    emptyBrief,
    stallForever,
    serverValidationNodeId,
  };
}

function estimateTokens(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(18, Math.round(words * 1.35) + 12);
}

function extractSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && !part.startsWith('##'))
    .map((part) => part.replace(/^[-*#\d.)\s]+/, '').trim())
    .filter((part) => part.length > 0);
}

function formatUpstreamInput(
  graph: Graph,
  upstreamIds: string[],
  outputs: Map<string, string>,
): string {
  const nodeById = new Map(graph.nodes.map((node) => [node.id, node]));
  const sections = upstreamIds.map((id) => {
    const label = nodeById.get(id)?.data.label ?? id;
    const text = outputs.get(id) ?? '';
    return `## ${label}\n${text}`;
  });
  return sections.join('\n\n');
}

function synthesizeAiOutput(node: GraphNode, upstreamInput: string): string {
  const sentences = extractSentences(upstreamInput).filter((line) => line.length >= 12);
  const picked = sentences.slice(0, 3);
  if (picked.length === 0) {
    return `${node.data.label}: Reviewed upstream input and recorded no concrete items to highlight.`;
  }
  const bullets = picked.map((line) => {
    const cleaned = line.endsWith('.') ? line : `${line}.`;
    return `- ${cleaned}`;
  });
  return `${node.data.label} summary:\n${bullets.join('\n')}`;
}

function synthesizeBrief(
  briefNode: GraphNode | undefined,
  upstreamIds: string[],
  outputs: Map<string, string>,
  nodeLabels: Map<string, string>,
  degradeProvenance: boolean,
): { text: string; brief: Brief } {
  const segments: BriefSegment[] = [];

  for (const sourceId of upstreamIds) {
    const raw = outputs.get(sourceId) ?? '';
    const lines = extractSentences(raw)
      .filter((line) => !line.endsWith('summary:'))
      .slice(0, 2);

    for (const line of lines) {
      segments.push({
        text: line.endsWith('.') ? line : `${line}.`,
        sources: [sourceId],
      });
    }
  }

  if (upstreamIds.length >= 2) {
    const labelList = upstreamIds.map((id) => nodeLabels.get(id) ?? id).join(' and ');
    segments.push({
      text: `Overall takeaway connects findings from ${labelList} into a single handoff for review.`,
      sources: [...upstreamIds],
    });
  }

  if (segments.length === 0) {
    const fallbackText = briefNode
      ? `${briefNode.data.label}: Run completed with no upstream content to summarize.`
      : 'Run completed with no brief node output.';
    segments.push({
      text: fallbackText,
      sources: upstreamIds.slice(0, 1),
    });
  }

  const bounded = segments.slice(0, 8).map((segment, index) => {
    if (degradeProvenance && index % 2 === 1) {
      return { text: segment.text, sources: [] };
    }
    return segment;
  });

  return {
    text: bounded.map((segment) => segment.text).join(' '),
    brief: {
      segments: bounded,
      provenanceDegraded: degradeProvenance,
    },
  };
}

export function createSimulatedRunRecord(input: {
  id: string;
  workflowId: string;
  graph: Graph;
  createdAtMs: number;
  createdSeq: number;
  triggers: RunTriggers;
}): SimulatedRunRecord {
  const ordered = getTopologicalOrder(input.graph.nodes, input.graph.edges);
  const levels = computeDependencyLevels(
    input.graph.nodes.map((node) => node.id),
    input.graph.edges,
  );
  const maxLevel = levels.size > 0 ? Math.max(...levels.values()) : 0;
  const levelCount = maxLevel + 1;
  // Keeps active execution inside the 6–10 second target range across typical graph depths.
  const totalExecutionMs = Math.min(9000, Math.max(6000, levelCount * 1850));

  const failNodeId = input.triggers.shouldFail
    ? (ordered.find((node) => node.type === 'ai')?.id ?? null)
    : null;

  const nodeLabels = new Map(input.graph.nodes.map((node) => [node.id, node.data.label]));
  const computedInputs = new Map<string, string | null>();
  const computedOutputs = new Map<string, string>();
  const computedTokens = new Map<string, { input: number; output: number }>();

  let briefResult: { text: string; brief: Brief } = {
    text: '',
    brief: { segments: [], provenanceDegraded: input.triggers.degradeProvenance },
  };

  for (const node of ordered) {
    const upstreamIds = getUpstreamIds(input.graph.edges, node.id);

    if (node.type === 'input') {
      computedInputs.set(node.id, null);
      computedOutputs.set(node.id, node.data.text);
      computedTokens.set(node.id, { input: 0, output: 0 });
      continue;
    }

    const combinedInput = formatUpstreamInput(input.graph, upstreamIds, computedOutputs);
    computedInputs.set(node.id, combinedInput);

    if (node.type === 'join') {
      computedOutputs.set(node.id, combinedInput);
      computedTokens.set(node.id, { input: 0, output: 0 });
      continue;
    }

    if (node.type === 'ai') {
      const output = synthesizeAiOutput(node, combinedInput);
      computedOutputs.set(node.id, output);
      computedTokens.set(node.id, {
        input: estimateTokens(`${node.data.prompt}\n${combinedInput}`),
        output: estimateTokens(output),
      });
      continue;
    }

    briefResult = input.triggers.emptyBrief
      ? {
          text: '',
          brief: { segments: [], provenanceDegraded: input.triggers.degradeProvenance },
        }
      : synthesizeBrief(
          node,
          upstreamIds,
          computedOutputs,
          nodeLabels,
          input.triggers.degradeProvenance,
        );
    computedOutputs.set(node.id, briefResult.text);
    computedTokens.set(node.id, {
      input: estimateTokens(`${node.data.prompt}\n${combinedInput}`),
      output: input.triggers.emptyBrief ? 0 : estimateTokens(briefResult.text),
    });
  }

  return {
    id: input.id,
    workflowId: input.workflowId,
    createdAtMs: input.createdAtMs,
    createdSeq: input.createdSeq,
    graph: input.graph,
    degradeProvenance: input.triggers.degradeProvenance,
    stallForever: input.triggers.stallForever,
    failNodeId,
    levels,
    levelCount,
    totalExecutionMs,
    computedOutputs,
    computedInputs,
    computedTokens,
    computedBrief: briefResult.brief,
  };
}

export function materializeSimulatedRun(record: SimulatedRunRecord, nowMs: number): RunDetail {
  const createdAt = new Date(record.createdAtMs).toISOString();
  const activeStartMs = record.createdAtMs + QUEUED_HOLD_MS;
  const levelMs = record.totalExecutionMs / record.levelCount;
  const effectiveNowMs =
    record.stallForever && nowMs >= activeStartMs
      ? Math.min(nowMs, activeStartMs + Math.round(levelMs * 1.4))
      : nowMs;

  const isQueued = effectiveNowMs < activeStartMs;
  const skippedIds = record.failNodeId
    ? getDescendants(record.graph.edges, record.failNodeId)
    : new Set<string>();

  const failNode = record.failNodeId
    ? record.graph.nodes.find((node) => node.id === record.failNodeId)
    : undefined;
  const failLevel = record.failNodeId ? (record.levels.get(record.failNodeId) ?? 0) : 0;
  const failEndMs = activeStartMs + (failLevel + 1) * levelMs;
  const hasFailed = record.failNodeId !== null && effectiveNowMs >= failEndMs;

  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let latestFinishedMs = activeStartMs;

  const nodeRuns: NodeRun[] = record.graph.nodes.map((node) => {
    const upstreamNodeIds = getUpstreamIds(record.graph.edges, node.id);
    const level = record.levels.get(node.id) ?? 0;
    const nodeStartMs = activeStartMs + level * levelMs;
    const nodeEndMs = nodeStartMs + levelMs;
    const usesModel = node.type === 'ai' || node.type === 'brief';
    const tokens = record.computedTokens.get(node.id) ?? { input: 0, output: 0 };

    if (isQueued) {
      return {
        nodeId: node.id,
        nodeType: node.type,
        label: node.data.label,
        status: 'pending',
        upstreamNodeIds,
        inputText: null,
        outputText: null,
        model: null,
        inputTokens: 0,
        outputTokens: 0,
        errorCode: null,
        errorMessage: null,
        startedAt: null,
        finishedAt: null,
      };
    }

    if (skippedIds.has(node.id) && hasFailed) {
      latestFinishedMs = Math.max(latestFinishedMs, failEndMs);
      return {
        nodeId: node.id,
        nodeType: node.type,
        label: node.data.label,
        status: 'skipped',
        upstreamNodeIds,
        inputText: null,
        outputText: null,
        model: null,
        inputTokens: 0,
        outputTokens: 0,
        errorCode: 'UPSTREAM_FAILED',
        errorMessage: `Skipped because "${failNode?.data.label ?? record.failNodeId}" failed.`,
        startedAt: null,
        finishedAt: new Date(failEndMs).toISOString(),
      };
    }

    if (effectiveNowMs < nodeStartMs) {
      return {
        nodeId: node.id,
        nodeType: node.type,
        label: node.data.label,
        status: 'pending',
        upstreamNodeIds,
        inputText: null,
        outputText: null,
        model: null,
        inputTokens: 0,
        outputTokens: 0,
        errorCode: null,
        errorMessage: null,
        startedAt: null,
        finishedAt: null,
      };
    }

    if (effectiveNowMs < nodeEndMs) {
      return {
        nodeId: node.id,
        nodeType: node.type,
        label: node.data.label,
        status: 'running',
        upstreamNodeIds,
        inputText: record.computedInputs.get(node.id) ?? null,
        outputText: null,
        model: usesModel ? DEMO_MODEL : null,
        inputTokens: 0,
        outputTokens: 0,
        errorCode: null,
        errorMessage: null,
        startedAt: new Date(nodeStartMs).toISOString(),
        finishedAt: null,
      };
    }

    latestFinishedMs = Math.max(latestFinishedMs, nodeEndMs);

    if (node.id === record.failNodeId) {
      totalInputTokens += tokens.input;
      return {
        nodeId: node.id,
        nodeType: node.type,
        label: node.data.label,
        status: 'failed',
        upstreamNodeIds,
        inputText: record.computedInputs.get(node.id) ?? null,
        outputText: null,
        model: usesModel ? DEMO_MODEL : null,
        inputTokens: tokens.input,
        outputTokens: 0,
        errorCode: 'UPSTREAM_ERROR',
        errorMessage: `Model request failed while executing "${node.data.label}".`,
        startedAt: new Date(nodeStartMs).toISOString(),
        finishedAt: new Date(nodeEndMs).toISOString(),
      };
    }

    totalInputTokens += tokens.input;
    totalOutputTokens += tokens.output;

    return {
      nodeId: node.id,
      nodeType: node.type,
      label: node.data.label,
      status: 'succeeded',
      upstreamNodeIds,
      inputText: record.computedInputs.get(node.id) ?? null,
      outputText: record.computedOutputs.get(node.id) ?? null,
      model: usesModel ? DEMO_MODEL : null,
      inputTokens: tokens.input,
      outputTokens: tokens.output,
      errorCode: null,
      errorMessage: null,
      startedAt: new Date(nodeStartMs).toISOString(),
      finishedAt: new Date(nodeEndMs).toISOString(),
    };
  });

  const allTerminal = nodeRuns.every(
    (item) => item.status === 'succeeded' || item.status === 'failed' || item.status === 'skipped',
  );

  if (isQueued) {
    return {
      id: record.id,
      workflowId: record.workflowId,
      status: 'queued',
      isSeed: false,
      createdAt,
      startedAt: null,
      finishedAt: null,
      errorCode: null,
      errorMessage: null,
      inputTokens: 0,
      outputTokens: 0,
      graph: structuredClone(record.graph),
      nodeRuns,
      brief: null,
    };
  }

  if (!allTerminal) {
    return {
      id: record.id,
      workflowId: record.workflowId,
      status: 'running',
      isSeed: false,
      createdAt,
      startedAt: new Date(activeStartMs).toISOString(),
      finishedAt: null,
      errorCode: null,
      errorMessage: null,
      inputTokens: totalInputTokens,
      outputTokens: totalOutputTokens,
      graph: structuredClone(record.graph),
      nodeRuns,
      brief: null,
    };
  }

  if (hasFailed) {
    return {
      id: record.id,
      workflowId: record.workflowId,
      status: 'failed',
      isSeed: false,
      createdAt,
      startedAt: new Date(activeStartMs).toISOString(),
      finishedAt: new Date(latestFinishedMs).toISOString(),
      errorCode: 'UPSTREAM_ERROR',
      errorMessage: `Run failed at step "${failNode?.data.label ?? record.failNodeId}".`,
      inputTokens: totalInputTokens,
      outputTokens: totalOutputTokens,
      graph: structuredClone(record.graph),
      nodeRuns,
      brief: null,
    };
  }

  return {
    id: record.id,
    workflowId: record.workflowId,
    status: 'succeeded',
    isSeed: false,
    createdAt,
    startedAt: new Date(activeStartMs).toISOString(),
    finishedAt: new Date(activeStartMs + record.totalExecutionMs).toISOString(),
    errorCode: null,
    errorMessage: null,
    inputTokens: totalInputTokens,
    outputTokens: totalOutputTokens,
    graph: structuredClone(record.graph),
    nodeRuns,
    brief: structuredClone(record.computedBrief),
  };
}
