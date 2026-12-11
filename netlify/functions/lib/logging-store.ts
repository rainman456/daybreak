import type { RunStore } from "../../../shared/engine/store";
import { logEvent, type LogFields } from "./logger";

export type EventLogger = (event: string, fields: LogFields) => void;

export function withRunLogging(store: RunStore, log: EventLogger = logEvent): RunStore {
  const startedAt = new Map<string, number>();
  const key = (runId: string, nodeId: string) => `${runId}:${nodeId}`;
  const duration = (runId: string, nodeId: string): number | undefined => {
    const started = startedAt.get(key(runId, nodeId));
    startedAt.delete(key(runId, nodeId));
    return started === undefined ? undefined : Date.now() - started;
  };

  return {
    ...store,
    async claimRun(input) {
      const claimed = await store.claimRun(input);
      log("run_claimed", {
        runId: input.runId,
        status: claimed ? "running" : "not_claimed",
      });
      return claimed;
    },
    async markNodeRunning(input) {
      startedAt.set(key(input.runId, input.nodeId), Date.now());
      await store.markNodeRunning(input);
    },
    async completeNode(input) {
      await store.completeNode(input);
      log("node_run", {
        runId: input.runId,
        nodeId: input.nodeId,
        status: "succeeded",
        durationMs: duration(input.runId, input.nodeId),
        inputTokens: input.result.inputTokens,
        outputTokens: input.result.outputTokens,
      });
    },
    async failNode(input) {
      await store.failNode(input);
      log("node_run", {
        runId: input.runId,
        nodeId: input.nodeId,
        status: "failed",
        durationMs: duration(input.runId, input.nodeId),
        errorCode: input.error.errorCode,
      });
    },
    async skipNode(input) {
      await store.skipNode(input);
      log("node_run", {
        runId: input.runId,
        nodeId: input.nodeId,
        status: "skipped",
        durationMs: duration(input.runId, input.nodeId),
        errorCode: input.error.errorCode,
      });
    },
    async finishRun(input) {
      await store.finishRun(input);
      log("run_finished", {
        runId: input.runId,
        status: input.status,
        inputTokens: input.inputTokens,
        outputTokens: input.outputTokens,
        errorCode: input.errorCode ?? undefined,
      });
    },
  };
}
