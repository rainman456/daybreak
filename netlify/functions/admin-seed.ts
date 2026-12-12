import { defaultApiDeps } from "./lib/api/deps";
import { createAdminSeedHandler } from "./lib/api/admin-seed";

const handler = createAdminSeedHandler(defaultApiDeps(), process.env.ADMIN_TOKEN ?? "");

export default (req: Request): Promise<Response> => handler(req);

export const config = {
  path: "/api/admin/seed",
  method: "POST",
};
