import { defaultApiDeps } from "./lib/api/deps";
import type { FunctionContext } from "./lib/api/types";
import { createRunsHandler } from "./lib/api/runs";

const handler = createRunsHandler(defaultApiDeps());

export default (req: Request, context: FunctionContext): Promise<Response> =>
  handler(req, context);

export const config = {
  path: "/api/runs",
  method: "POST",
};
