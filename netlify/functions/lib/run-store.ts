import type { RunStore } from "../../../shared/engine/store";
import type { DaybreakDb } from "./db";

export function createDatabaseRunStore(
  db: DaybreakDb,
  options: { model?: string } = {},
): RunStore {
  const model = options.model ?? null;

  return {
    claimRun: ({ runId, startedAt }) => db.claimRun(runId, startedAt),
    createNodeRuns: ({ runId, nodeRuns }) => db.insertNodeRuns(runId, nodeRuns),
    markNodeRunning: ({ runId, nodeId, startedAt }) =>
      db.updateNodeRun(runId, nodeId, { status: "running", startedAt }),
    completeNode: ({ runId, nodeId, result }) =>
      db.updateNodeRun(runId, nodeId, {
        status: "succeeded",
        inputText: result.inputText,
        outputText: result.outputText,
        outputJson: result.outputJson,
        model,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        finishedAt: result.finishedAt,
      }),
    failNode: ({ runId, nodeId, error }) =>
      db.updateNodeRun(runId, nodeId, {
        status: "failed",
        errorCode: error.errorCode,
        errorMessage: error.errorMessage,
        finishedAt: error.finishedAt,
      }),
    skipNode: ({ runId, nodeId, error }) =>
      db.updateNodeRun(runId, nodeId, {
        status: "skipped",
        errorCode: error.errorCode,
        errorMessage: error.errorMessage,
        finishedAt: error.finishedAt,
      }),
    finishRun: ({ runId, ...finish }) => db.finishRun(runId, finish),
  };
}
