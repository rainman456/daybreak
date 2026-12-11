import {
  AI_MAX_TOKENS,
  BRIEF_MAX_TOKENS,
  MODEL_CONCURRENCY,
  MODEL_RETRY_DELAY_MS,
  NODE_RETRY_LIMIT,
} from "../limits";
import type { Graph, GraphNode } from "../graph.schema";
import { upstreamOf, topoLevels } from "../graph.utils";
import { validateGraph } from "../graph.validate";
import { formatUpstreamBlocks, type UpstreamOutput } from "./format";
import { ModelError, type ModelClient, type ModelRequest, type ModelResponse } from "./model";
import { fallbackBrief, parseBrief, type BriefOutput } from "./parse-brief";
import { AI_SYSTEM_PROMPT, BRIEF_RETRY_SENTENCE, BRIEF_SYSTEM_PROMPT, buildUserMessage } from "./prompts";
import type { RunStore } from "./store";

export interface Clock {
  now(): Date;
  sleep(ms: number): Promise<void>;
}

export interface RunInput {
  id: string;
  graphSnapshot: Graph;
}

export interface RunDeps {
  model: ModelClient;
  store: RunStore;
  clock: Clock;
}

export interface RunResult {
  executed: boolean;
  status: "succeeded" | "failed" | null;
  brief: BriefOutput | null;
  inputTokens: number;
  outputTokens: number;
  errorCode: string | null;
}

interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
}

interface NodeOutcome {
  inputText: string | null;
  outputText: string;
  outputJson: BriefOutput | null;
}

function toErrorInfo(error: unknown): { code: string; message: string } {
  if (error instanceof ModelError) return { code: error.code, message: error.message };
  return { code: "INTERNAL", message: "Unexpected error while executing the node." };
}

function renderBrief(segments: { text: string }[]): string {
  return segments.map((segment) => `- ${segment.text}`).join("\n");
}

async function callModelWithRetry(
  deps: RunDeps,
  request: ModelRequest,
  usage: TokenUsage,
): Promise<ModelResponse> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      const response = await deps.model(request);
      usage.inputTokens += response.inputTokens;
      usage.outputTokens += response.outputTokens;
      return response;
    } catch (error) {
      const retryable = error instanceof ModelError && error.retryable;
      if (!retryable || attempt >= NODE_RETRY_LIMIT) throw error;
      await deps.clock.sleep(MODEL_RETRY_DELAY_MS);
    }
  }
}

async function executeNode(
  node: GraphNode,
  graph: Graph,
  outputs: Map<string, string>,
  nodeById: Map<string, GraphNode>,
  deps: RunDeps,
  usage: TokenUsage,
): Promise<NodeOutcome> {
  if (node.type === "input") {
    return { inputText: null, outputText: node.data.text, outputJson: null };
  }

  const upstreams: UpstreamOutput[] = upstreamOf(graph, node.id).map((id) => ({
    id,
    label: nodeById.get(id)?.data.label ?? id,
    outputText: outputs.get(id) ?? "",
  }));
  const blocks = formatUpstreamBlocks(upstreams);

  if (node.type === "join") {
    return { inputText: blocks, outputText: blocks, outputJson: null };
  }

  const maxTokens = node.data.maxTokens;

  if (node.type === "ai") {
    const response = await callModelWithRetry(
      deps,
      {
        system: AI_SYSTEM_PROMPT,
        user: buildUserMessage(node.data.prompt, blocks),
        maxTokens: maxTokens ?? AI_MAX_TOKENS,
      },
      usage,
    );
    return { inputText: blocks, outputText: response.text, outputJson: null };
  }

  const briefMaxTokens = maxTokens ?? BRIEF_MAX_TOKENS;
  const allowedSources = upstreamOf(graph, node.id);
  const first = await callModelWithRetry(
    deps,
    {
      system: BRIEF_SYSTEM_PROMPT,
      user: buildUserMessage(node.data.prompt, blocks),
      maxTokens: briefMaxTokens,
    },
    usage,
  );
  let parsed = parseBrief(first.text, allowedSources);
  if (!parsed.ok) {
    const second = await callModelWithRetry(
      deps,
      {
        system: BRIEF_SYSTEM_PROMPT,
        user: buildUserMessage(`${node.data.prompt} ${BRIEF_RETRY_SENTENCE}`, blocks),
        maxTokens: briefMaxTokens,
      },
      usage,
    );
    parsed = parseBrief(second.text, allowedSources);
    if (!parsed.ok) {
      const fallback = fallbackBrief(second.text, allowedSources);
      return { inputText: blocks, outputText: renderBrief(fallback.segments), outputJson: fallback };
    }
  }

  const brief: BriefOutput = { segments: parsed.segments, provenanceDegraded: parsed.provenanceDegraded };
  return { inputText: blocks, outputText: renderBrief(brief.segments), outputJson: brief };
}

async function runWithConcurrency<T>(
  items: T[],
  limit: number,
  task: (item: T) => Promise<void>,
): Promise<void> {
  const queue = [...items];
  const workers = Array.from({ length: Math.min(limit, queue.length) }, async () => {
    while (queue.length > 0) {
      const item = queue.shift() as T;
      await task(item);
    }
  });
  await Promise.all(workers);
}

export async function executeRun(run: RunInput, deps: RunDeps): Promise<RunResult> {
  const { store, clock } = deps;
  const now = () => clock.now().toISOString();
  const usage: TokenUsage = { inputTokens: 0, outputTokens: 0 };

  try {
    const claimed = await store.claimRun({ runId: run.id, startedAt: now() });
    if (!claimed) {
      return {
        executed: false,
        status: null,
        brief: null,
        inputTokens: 0,
        outputTokens: 0,
        errorCode: null,
      };
    }

    const graph = run.graphSnapshot;
    const issues = validateGraph(graph);
    if (issues.length > 0) {
      await store.finishRun({
        runId: run.id,
        status: "failed",
        inputTokens: 0,
        outputTokens: 0,
        errorCode: "VALIDATION_ERROR",
        errorMessage: `Graph is invalid (${issues.length} issue${issues.length === 1 ? "" : "s"}).`,
        finishedAt: now(),
      });
      return {
        executed: true,
        status: "failed",
        brief: null,
        inputTokens: 0,
        outputTokens: 0,
        errorCode: "VALIDATION_ERROR",
      };
    }

    const nodeById = new Map(graph.nodes.map((node) => [node.id, node]));
    await store.createNodeRuns({
      runId: run.id,
      nodeRuns: graph.nodes.map((node) => ({
        nodeId: node.id,
        nodeType: node.type,
        label: node.data.label,
        upstreamNodeIds: upstreamOf(graph, node.id),
      })),
    });

    const outputs = new Map<string, string>();
    const failed = new Set<string>();
    let brief: BriefOutput | null = null;
    let runError: { code: string; message: string } | null = null;

    for (const level of topoLevels(graph)) {
      const runnable: GraphNode[] = [];
      for (const nodeId of level) {
        const node = nodeById.get(nodeId) as GraphNode;
        const failedUpstream = upstreamOf(graph, nodeId).filter((id) => failed.has(id));
        if (failedUpstream.length > 0) {
          failed.add(nodeId);
          const error = {
            errorCode: "UPSTREAM_FAILED",
            errorMessage: `Upstream node failed: ${failedUpstream.join(", ")}.`,
            finishedAt: now(),
          };
          if (runError === null) runError = { code: error.errorCode, message: error.errorMessage };
          await store.skipNode({ runId: run.id, nodeId, error });
        } else {
          runnable.push(node);
        }
      }

      await runWithConcurrency(runnable, MODEL_CONCURRENCY, async (node) => {
        const nodeUsage: TokenUsage = { inputTokens: 0, outputTokens: 0 };
        await store.markNodeRunning({ runId: run.id, nodeId: node.id, startedAt: now() });
        try {
          const outcome = await executeNode(node, graph, outputs, nodeById, deps, nodeUsage);
          outputs.set(node.id, outcome.outputText);
          if (outcome.outputJson !== null) brief = outcome.outputJson;
          usage.inputTokens += nodeUsage.inputTokens;
          usage.outputTokens += nodeUsage.outputTokens;
          await store.completeNode({
            runId: run.id,
            nodeId: node.id,
            result: {
              inputText: outcome.inputText,
              outputText: outcome.outputText,
              outputJson: outcome.outputJson,
              inputTokens: nodeUsage.inputTokens,
              outputTokens: nodeUsage.outputTokens,
              finishedAt: now(),
            },
          });
        } catch (error) {
          usage.inputTokens += nodeUsage.inputTokens;
          usage.outputTokens += nodeUsage.outputTokens;
          failed.add(node.id);
          const info = toErrorInfo(error);
          if (runError === null) runError = { code: info.code, message: info.message };
          await store.failNode({
            runId: run.id,
            nodeId: node.id,
            error: { errorCode: info.code, errorMessage: info.message, finishedAt: now() },
          });
        }
      });
    }

    const briefNode = graph.nodes.find((node) => node.type === "brief");
    const status = failed.size === 0 ? "succeeded" : "failed";
    const briefResult = briefNode && !failed.has(briefNode.id) ? brief : null;

    await store.finishRun({
      runId: run.id,
      status,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      errorCode: runError?.code ?? null,
      errorMessage: runError?.message ?? null,
      finishedAt: now(),
    });

    return {
      executed: true,
      status,
      brief: briefResult,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      errorCode: runError?.code ?? null,
    };
  } catch {
    try {
      await store.finishRun({
        runId: run.id,
        status: "failed",
        inputTokens: usage.inputTokens,
        outputTokens: usage.outputTokens,
        errorCode: "INTERNAL",
        errorMessage: "Unexpected error while executing the run.",
        finishedAt: now(),
      });
    } catch {
      // Never throw out of executeRun, even if persisting the failure fails.
    }
    return {
      executed: true,
      status: "failed",
      brief: null,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      errorCode: "INTERNAL",
    };
  }
}
