import { z } from "zod";
import { graphSchema } from "../../../../shared/graph.schema";
import { validateGraph } from "../../../../shared/graph.validate";
import {
  RATE_LIMIT_WINDOW_MS,
  WORKFLOW_CREATE_LIMIT,
  WORKFLOW_DESCRIPTION_MAX,
  WORKFLOW_NAME_MAX,
} from "../../../../shared/limits";
import { clientHashForIp, createEditToken, hashEditToken } from "../auth";
import { apiError, json, notFound, readJsonBody } from "../http";
import { checkWindowLimit } from "../ratelimit";
import { toWorkflow, toWorkflowSummary } from "./mappers";
import type { ApiDeps, FunctionContext } from "./types";

const createWorkflowBody = z.object({
  name: z.string().min(1).max(WORKFLOW_NAME_MAX),
  description: z.string().max(WORKFLOW_DESCRIPTION_MAX).optional(),
  graph: graphSchema,
});

async function createWorkflow(
  req: Request,
  context: FunctionContext,
  deps: ApiDeps,
): Promise<Response> {
  const body = await readJsonBody(req, createWorkflowBody);
  if (!body.ok) return body.response;

  const issues = validateGraph(body.data.graph);
  if (issues.length > 0) {
    return apiError(400, "VALIDATION_ERROR", "Graph is invalid.", { details: issues });
  }

  const clientHash = clientHashForIp(context.ip, deps.clientHashSalt);
  const now = deps.now();
  const window = await deps.db.countRecentWorkflowCreates(
    clientHash,
    new Date(now.getTime() - RATE_LIMIT_WINDOW_MS).toISOString(),
  );
  const limit = checkWindowLimit({
    count: window.count,
    limit: WORKFLOW_CREATE_LIMIT,
    oldestCreatedAt: window.oldestCreatedAt,
    windowMs: RATE_LIMIT_WINDOW_MS,
    now,
  });
  if (!limit.allowed) {
    return apiError(429, "RATE_LIMITED", "Too many workflows created. Try again later.", {
      retryAfterSeconds: limit.retryAfterSeconds,
    });
  }

  const editToken = createEditToken();
  const workflow = await deps.db.createWorkflow({
    name: body.data.name,
    description: body.data.description ?? "",
    graph: body.data.graph,
    editTokenHash: hashEditToken(editToken),
    createdByClientHash: clientHash,
  });

  return json({ workflow: toWorkflow(workflow), editToken }, { status: 201 });
}

export function createWorkflowsHandler(deps: ApiDeps) {
  return async (req: Request, context: FunctionContext): Promise<Response> => {
    if (req.method === "GET") {
      const rows = await deps.db.listWorkflows();
      return json({ workflows: rows.map(toWorkflowSummary) });
    }
    if (req.method === "POST") {
      return createWorkflow(req, context, deps);
    }
    return notFound();
  };
}
