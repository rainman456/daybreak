import { defaultApiDeps } from "./lib/api/deps";
import type { FunctionContext } from "./lib/api/types";
import { createWorkflowsHandler } from "./lib/api/workflows";
import { withErrorEnvelope } from "./lib/http";

const handler = createWorkflowsHandler(defaultApiDeps());

export default (req: Request, context: FunctionContext): Promise<Response> =>
  withErrorEnvelope(() => handler(req, context));

export const config = {
  path: "/api/workflows",
  method: ["GET", "POST"],
};
