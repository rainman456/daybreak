import { createRunTrigger, EXECUTOR_PATH } from "../netlify/functions/lib/executor-trigger";

test("posts the run id to the executor on the same origin with the internal token", async () => {
  const calls: { url: string; init: RequestInit | undefined }[] = [];
  const fakeFetch = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    return new Response(null, { status: 202 });
  }) as typeof fetch;

  process.env.INTERNAL_TOKEN = "secret-token";
  try {
    await createRunTrigger(fakeFetch)({ runId: "run-1", origin: "https://example.netlify.app" });
  } finally {
    delete process.env.INTERNAL_TOKEN;
  }

  expect(calls).toHaveLength(1);
  expect(calls[0].url).toBe(`https://example.netlify.app${EXECUTOR_PATH}`);
  expect(calls[0].init?.method).toBe("POST");
  const headers = calls[0].init?.headers as Record<string, string>;
  expect(headers["x-internal-token"]).toBe("secret-token");
  expect(headers["content-type"]).toBe("application/json");
  expect(JSON.parse(String(calls[0].init?.body))).toEqual({ runId: "run-1" });
});

test("swallows network errors so the run stays queued for the lazy timeout", async () => {
  const fakeFetch = (async () => {
    throw new Error("offline");
  }) as typeof fetch;

  await expect(
    createRunTrigger(fakeFetch)({ runId: "run-1", origin: "https://example.netlify.app" }),
  ).resolves.toBeUndefined();
});
