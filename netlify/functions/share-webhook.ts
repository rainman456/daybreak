import { createShareWebhookHandler } from "./lib/api/share";
import { withErrorEnvelope } from "./lib/http";

const handler = createShareWebhookHandler();

export default (req: Request): Promise<Response> => withErrorEnvelope(() => handler(req));

export const config = {
  path: "/api/share/webhook",
  method: "POST",
};
