import { z } from "zod";
import { applyInputOverrides, upstreamOf } from "../../../../shared/graph.utils";
import { validateGraph } from "../../../../shared/graph.validate";
import {
  GLOBAL_IN_FLIGHT_LIMIT,
  IN_FLIGHT_WINDOW_MS,
  RATE_LIMIT_WINDOW_MS,
  RUNS_PER_CLIENT_LIMIT,
} from "../../../../shared/limits";
import { clientHashForIp } from "../auth";
import { apiError, json, notFound, readJsonBody } from "../http";
import { checkWindowLimit } from "../ratelimit";
import { toRunDetail } from "./mappers";
import type { ApiDeps, FunctionContext } from "./types";

const createRunBody = z.object({
  workflowId: z.string().uuid(),
  inputOverrides: z.record(z.string(), z.string()).optional(),
});

export function createRunsHandler(deps: ApiDeps) {
  return async (req: Request, context: FunctionContext): Promise<Response> => {
    if (req.method !== "POST") return notFound();
    if (deps.runsDisabled) {
      return apiError(503, "RUNS_DISABLED", "Runs are temporarily disabled.");
    }

    const body = await readJsonBody(req, createRunBody);
    if (!body.ok) return body.response;

    const workflow = await deps.db.getWorkflow(body.data.workflowId);
    if (!workflow) return notFound();

    const graph = applyInputOverrides(workflow.graph, body.data.inputOverrides ?? {});
    const issues = validateGraph(graph);
    if (issues.length > 0) {
      return apiError(400, "VALIDATION_ERROR", "Graph is invalid.", { details: issues });
    }

    const clientHash = clientHashForIp(context.ip, deps.clientHashSalt);
    const now = deps.now();
    const recent = await deps.db.countRecentRuns(
      clientHash,
      new Date(now.getTime() - RATE_LIMIT_WINDOW_MS).toISOString(),
    );
    const clientLimit = checkWindowLimit({
      count: recent.count,
      limit: RUNS_PER_CLIENT_LIMIT,
      oldestCreatedAt: recent.oldestCreatedAt,
      windowMs: RATE_LIMIT_WINDOW_MS,
      now,
    });
    if (!clientLimit.allowed) {
      return apiError(429, "RATE_LIMITED", "Too many runs. Try again later.", {
        retryAfterSeconds: clientLimit.retryAfterSeconds,
      });
    }

    const inFlight = await deps.db.countInFlightRuns(
      new Date(now.getTime() - IN_FLIGHT_WINDOW_MS).toISOString(),
    );
    if (inFlight >= GLOBAL_IN_FLIGHT_LIMIT) {
      return apiError(429, "RATE_LIMITED", "Too many runs in progress. Try again shortly.", {
        retryAfterSeconds: 60,
      });
    }

    const detail = await deps.db.createRun({
      workflowId: workflow.id,
      graphSnapshot: graph,
      clientHash,
      nodeRuns: graph.nodes.map((node) => ({
        nodeId: node.id,
        nodeType: node.type,
        label: node.data.label,
        upstreamNodeIds: upstreamOf(graph, node.id),
      })),
    });

    await deps.triggerRun({ runId: detail.id, origin: new URL(req.url).origin });

    return json({ run: toRunDetail(detail) }, { status: 201 });
  };
}
