import { z } from "zod";
import { apiError, json, notFound, readJsonBody } from "../http";

const shareBody = z.object({
  webhookUrl: z.string().max(500),
  text: z.string().min(1).max(8000),
});

type WebhookKind = "slack" | "discord";

function detectWebhook(url: URL): WebhookKind | null {
  const host = url.hostname.toLowerCase();
  if (host === "hooks.slack.com") return "slack";
  if (
    (host === "discord.com" || host === "discordapp.com" || host === "ptb.discord.com" || host === "canary.discord.com") &&
    url.pathname.startsWith("/api/webhooks/")
  ) {
    return "discord";
  }
  return null;
}

function payloadFor(kind: WebhookKind, text: string): Record<string, string> {
  if (kind === "slack") return { text };
  return { content: text.length > 2000 ? `${text.slice(0, 1990)}…` : text };
}

export function createShareWebhookHandler(fetchImpl: typeof fetch = fetch) {
  return async (req: Request): Promise<Response> => {
    if (req.method !== "POST") return notFound();

    const body = await readJsonBody(req, shareBody);
    if (!body.ok) return body.response;

    let url: URL;
    try {
      url = new URL(body.data.webhookUrl);
    } catch {
      return apiError(400, "VALIDATION_ERROR", "Webhook URL is invalid.");
    }
    if (url.protocol !== "https:") {
      return apiError(400, "VALIDATION_ERROR", "Webhook URL must use https.");
    }
    const kind = detectWebhook(url);
    if (!kind) {
      return apiError(400, "VALIDATION_ERROR", "Only Slack or Discord webhook URLs are supported.");
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);
    try {
      const response = await fetchImpl(url.toString(), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payloadFor(kind, body.data.text)),
        signal: controller.signal,
      });
      if (!response.ok) {
        return apiError(502, "INTERNAL", "The webhook rejected the message. Check the URL and try again.");
      }
      return json({ ok: true });
    } catch {
      return apiError(504, "INTERNAL", "The webhook could not be reached. Try again.");
    } finally {
      clearTimeout(timeout);
    }
  };
}
