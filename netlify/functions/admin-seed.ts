import { defaultApiDeps } from "./lib/api/deps";
import { createAdminSeedHandler } from "./lib/api/admin-seed";
import { withErrorEnvelope } from "./lib/http";

const handler = createAdminSeedHandler(defaultApiDeps(), process.env.ADMIN_TOKEN ?? "");

export default (req: Request): Promise<Response> => withErrorEnvelope(() => handler(req));

export const config = {
  path: "/api/admin/seed",
  method: "POST",
};
