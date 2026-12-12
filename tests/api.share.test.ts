import { createShareWebhookHandler } from "../netlify/functions/lib/api/share";

const SLACK_URL = "https://hooks.slack.com/services/T000/B000/XXXX";
const DISCORD_URL = "https://discord.com/api/webhooks/123/abc";

function request(body: unknown): Request {
  return new Request("http://localhost/api/share/webhook", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });
}

function stubFetch(response: () => Response | Promise<Response>) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetchImpl = (async (url: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    return response();
  }) as typeof fetch;
  return { fetchImpl, calls };
}

test("posts a Slack text payload to the webhook", async () => {
  const { fetchImpl, calls } = stubFetch(() => new Response("ok", { status: 200 }));

  const response = await createShareWebhookHandler(fetchImpl)(
    request({ webhookUrl: SLACK_URL, text: "hello team" }),
  );

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ ok: true });
  expect(calls[0].url).toBe(SLACK_URL);
  expect(JSON.parse(String(calls[0].init?.body))).toEqual({ text: "hello team" });
});

test("posts a Discord content payload, truncated to its 2000 character limit", async () => {
  const { fetchImpl, calls } = stubFetch(() => new Response(null, { status: 204 }));

  const response = await createShareWebhookHandler(fetchImpl)(
    request({ webhookUrl: DISCORD_URL, text: "x".repeat(2500) }),
  );

  expect(response.status).toBe(200);
  const payload = JSON.parse(String(calls[0].init?.body)) as { content: string };
  expect(payload.content.length).toBe(1991);
  expect(payload.content.endsWith("…")).toBe(true);
});

test("rejects non-webhook URLs and plain http", async () => {
  const { fetchImpl, calls } = stubFetch(() => new Response("ok", { status: 200 }));
  const handler = createShareWebhookHandler(fetchImpl);

  expect((await handler(request({ webhookUrl: "https://example.com/hook", text: "x" }))).status).toBe(400);
  expect((await handler(request({ webhookUrl: "http://hooks.slack.com/services/x", text: "x" }))).status).toBe(400);
  expect((await handler(request({ webhookUrl: "not a url", text: "x" }))).status).toBe(400);
  expect((await handler(request({ webhookUrl: SLACK_URL }))).status).toBe(400);
  expect(calls).toHaveLength(0);
});

test("maps a rejected webhook to 502 and an unreachable one to 504", async () => {
  const rejected = await createShareWebhookHandler(async () => new Response("nope", { status: 500 }))(
    request({ webhookUrl: SLACK_URL, text: "x" }),
  );
  expect(rejected.status).toBe(502);

  const unreachable = await createShareWebhookHandler(async () => {
    throw new TypeError("fetch failed");
  })(request({ webhookUrl: SLACK_URL, text: "x" }));
  expect(unreachable.status).toBe(504);
});
