import { defaultApiDeps } from "./lib/api/deps";
import type { FunctionContext } from "./lib/api/types";
import { createWorkflowsHandler } from "./lib/api/workflows";

const handler = createWorkflowsHandler(defaultApiDeps());

export default (req: Request, context: FunctionContext): Promise<Response> =>
  handler(req, context);

export const config = {
  path: "/api/workflows",
  method: ["GET", "POST"],
};
