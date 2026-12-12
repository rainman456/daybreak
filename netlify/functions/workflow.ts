import { defaultApiDeps } from "./lib/api/deps";
import type { FunctionContext } from "./lib/api/types";
import { createWorkflowHandler } from "./lib/api/workflow";
import { withErrorEnvelope } from "./lib/http";

const handler = createWorkflowHandler(defaultApiDeps());

export default (req: Request, context: FunctionContext): Promise<Response> =>
  withErrorEnvelope(() => handler(req, context));

export const config = {
  path: "/api/workflows/:id",
  method: ["GET", "PUT"],
};
