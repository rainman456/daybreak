import executeRunBackground from "../netlify/functions/execute-run-background";

const originalToken = process.env.INTERNAL_TOKEN;

function call(headers: Record<string, string>, body?: unknown) {
  return executeRunBackground(
    new Request("http://localhost/api/internal/execute-run", {
      method: "POST",
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { "content-type": "application/json", ...headers },
    }),
  );
}

afterEach(() => {
  if (originalToken === undefined) {
    delete process.env.INTERNAL_TOKEN;
  } else {
    process.env.INTERNAL_TOKEN = originalToken;
  }
});

test("rejects missing and wrong internal tokens with 401", async () => {
  process.env.INTERNAL_TOKEN = "secret-internal";

  const missing = await call({});
  expect(missing.status).toBe(401);
  const body = (await missing.json()) as { error: { code: string } };
  expect(body.error.code).toBe("UNAUTHORIZED");

  expect((await call({ "x-internal-token": "wrong" })).status).toBe(401);
});

test("rejects every request when INTERNAL_TOKEN is not configured", async () => {
  delete process.env.INTERNAL_TOKEN;
  expect((await call({ "x-internal-token": "" })).status).toBe(401);
  expect((await call({ "x-internal-token": "anything" })).status).toBe(401);
});

test("validates the body only after the token check", async () => {
  process.env.INTERNAL_TOKEN = "secret-internal";

  expect(
    (await call({ "x-internal-token": "secret-internal" }, { runId: "not-a-uuid" })).status,
  ).toBe(400);
  expect((await call({ "x-internal-token": "wrong" }, { runId: "not-a-uuid" })).status).toBe(401);
});
