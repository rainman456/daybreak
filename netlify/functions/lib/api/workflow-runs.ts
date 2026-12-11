import { z } from "zod";
import { apiError, json, notFound } from "../http";
import { toRunSummary } from "./mappers";
import type { ApiDeps, FunctionContext } from "./types";

const uuidParam = z.string().uuid();

const runsQuery = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  seed: z.enum(["true", "false"]).optional(),
});

export function createWorkflowRunsHandler(deps: ApiDeps) {
  return async (req: Request, context: FunctionContext): Promise<Response> => {
    if (req.method !== "GET") return notFound();

    const parsedId = uuidParam.safeParse(context.params.id);
    if (!parsedId.success) return notFound();

    const params = Object.fromEntries(new URL(req.url).searchParams);
    const parsedQuery = runsQuery.safeParse(params);
    if (!parsedQuery.success) {
      return apiError(400, "VALIDATION_ERROR", "Query is invalid.", {
        details: parsedQuery.error.issues,
      });
    }

    const workflow = await deps.db.getWorkflow(parsedId.data);
    if (!workflow) return notFound();

    const seedOnly = parsedQuery.data.seed === undefined ? null : parsedQuery.data.seed === "true";
    const runs = await deps.db.listRunsForWorkflow(
      parsedId.data,
      parsedQuery.data.limit,
      seedOnly,
    );
    return json({ runs: runs.map(toRunSummary) });
  };
}
