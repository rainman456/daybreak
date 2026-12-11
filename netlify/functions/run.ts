import { defaultApiDeps } from "./lib/api/deps";
import type { FunctionContext } from "./lib/api/types";
import { createRunHandler } from "./lib/api/run";

const handler = createRunHandler(defaultApiDeps());

export default (req: Request, context: FunctionContext): Promise<Response> =>
  handler(req, context);

export const config = {
  path: "/api/runs/:id",
  method: "GET",
};
