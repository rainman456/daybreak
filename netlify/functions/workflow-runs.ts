import { defaultApiDeps } from "./lib/api/deps";
import type { FunctionContext } from "./lib/api/types";
import { createWorkflowRunsHandler } from "./lib/api/workflow-runs";
import { withErrorEnvelope } from "./lib/http";

const handler = createWorkflowRunsHandler(defaultApiDeps());

export default (req: Request, context: FunctionContext): Promise<Response> =>
  withErrorEnvelope(() => handler(req, context));

export const config = {
  path: "/api/workflows/:id/runs",
  method: "GET",
};
