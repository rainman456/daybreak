import { z } from "zod";
import { executeRun } from "../../shared/engine/execute-run";
import { constantTimeEqual } from "./lib/auth";
import { systemClock } from "./lib/clock";
import { getDaybreakDb } from "./lib/db";
import { apiError } from "./lib/http";
import { logEvent } from "./lib/logger";
import { withRunLogging } from "./lib/logging-store";
import { createAnthropicModelClient, DEFAULT_MODEL } from "./lib/model";
import { createDatabaseRunStore } from "./lib/run-store";

const bodySchema = z.object({ runId: z.string().uuid() });

export default async (req: Request): Promise<Response> => {
  const expected = process.env.INTERNAL_TOKEN ?? "";
  const provided = req.headers.get("x-internal-token") ?? "";
  if (expected.length === 0 || !constantTimeEqual(provided, expected)) {
    return apiError(401, "UNAUTHORIZED", "Unauthorized.");
  }

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Request body is invalid.");
  }

  try {
    const db = getDaybreakDb();
    const run = await db.getRunDetail(parsed.data.runId);
    if (!run) return apiError(404, "NOT_FOUND", "Run not found.");

    const modelId = process.env.DAYBREAK_MODEL ?? DEFAULT_MODEL;
    const store = withRunLogging(createDatabaseRunStore(db, { model: modelId }));
    const result = await executeRun(
      { id: run.id, graphSnapshot: run.graphSnapshot },
      { model: createAnthropicModelClient(undefined, modelId), store, clock: systemClock },
    );

    logEvent("run_executed", {
      runId: run.id,
      status: result.status ?? undefined,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
      errorCode: result.errorCode ?? undefined,
    });
  } catch {
    logEvent("run_executed", { runId: parsed.data.runId, status: "failed", errorCode: "INTERNAL" });
  }

  return new Response(null, { status: 202 });
};

export const config = {
  background: true,
  path: "/api/internal/execute-run",
};
