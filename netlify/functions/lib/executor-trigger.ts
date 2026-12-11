import { logEvent } from "./logger";

export const EXECUTOR_PATH = "/api/internal/execute-run";

export type RunTrigger = (input: { runId: string; origin: string }) => Promise<void>;

export function createRunTrigger(fetchImpl: typeof fetch = fetch): RunTrigger {
  return async ({ runId, origin }) => {
    const token = process.env.INTERNAL_TOKEN ?? "";
    try {
      const response = await fetchImpl(`${origin}${EXECUTOR_PATH}`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-internal-token": token },
        body: JSON.stringify({ runId }),
      });
      if (!response.ok) {
        logEvent("executor_trigger_failed", { runId, status: String(response.status) });
      }
    } catch {
      logEvent("executor_trigger_failed", { runId });
    }
  };
}

export const triggerRunExecutor: RunTrigger = createRunTrigger();
