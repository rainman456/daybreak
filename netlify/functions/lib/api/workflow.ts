import { z } from "zod";
import { graphSchema } from "../../../../shared/graph.schema";
import { validateGraph } from "../../../../shared/graph.validate";
import { WORKFLOW_DESCRIPTION_MAX, WORKFLOW_NAME_MAX } from "../../../../shared/limits";
import { verifyEditToken } from "../auth";
import { apiError, json, notFound, readJsonBody } from "../http";
import { toWorkflow } from "./mappers";
import type { ApiDeps, FunctionContext } from "./types";

const idOrSlugParam = z.string().min(1).max(64);
const uuidParam = z.string().uuid();

const updateWorkflowBody = z
  .object({
    name: z.string().min(1).max(WORKFLOW_NAME_MAX).optional(),
    description: z.string().max(WORKFLOW_DESCRIPTION_MAX).optional(),
    graph: graphSchema.optional(),
  })
  .refine(
    (value) =>
      value.name !== undefined || value.description !== undefined || value.graph !== undefined,
    { message: "At least one of name, description or graph is required." },
  );

async function updateWorkflow(
  req: Request,
  context: FunctionContext,
  deps: ApiDeps,
): Promise<Response> {
  const parsedId = uuidParam.safeParse(context.params.id);
  if (!parsedId.success) return notFound();

  const token = req.headers.get("x-edit-token");
  if (!token) return apiError(403, "FORBIDDEN", "Missing edit token.");

  const body = await readJsonBody(req, updateWorkflowBody);
  if (!body.ok) return body.response;

  const existing = await deps.db.getWorkflow(parsedId.data);
  if (!existing) return notFound();
  if (existing.isTemplate) return apiError(403, "FORBIDDEN", "Templates are read-only.");

  const editTokenHash = existing.editTokenHash;
  if (editTokenHash === null || !verifyEditToken(token, editTokenHash)) {
    return apiError(403, "FORBIDDEN", "Invalid edit token.");
  }

  if (body.data.graph !== undefined) {
    const issues = validateGraph(body.data.graph);
    if (issues.length > 0) {
      return apiError(400, "VALIDATION_ERROR", "Graph is invalid.", { details: issues });
    }
  }

  const updated = await deps.db.updateWorkflow({
    id: parsedId.data,
    editTokenHash,
    name: body.data.name,
    description: body.data.description,
    graph: body.data.graph,
  });
  if (!updated) return apiError(403, "FORBIDDEN", "Invalid edit token.");

  return json({ workflow: toWorkflow(updated) });
}

export function createWorkflowHandler(deps: ApiDeps) {
  return async (req: Request, context: FunctionContext): Promise<Response> => {
    if (req.method === "GET") {
      const parsed = idOrSlugParam.safeParse(context.params.id);
      if (!parsed.success) return notFound();
      const row = await deps.db.getWorkflow(parsed.data);
      return row ? json({ workflow: toWorkflow(row) }) : notFound();
    }
    if (req.method === "PUT") {
      return updateWorkflow(req, context, deps);
    }
    return notFound();
  };
}
