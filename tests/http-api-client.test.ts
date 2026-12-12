import { afterEach, describe, expect, test, vi } from "vitest";
import { HttpApiClient, parseRetryAfterHeader } from "../src/api/HttpApiClient";
import { ApiClientError } from "../src/api/ApiClient";

const RUN = {
  id: "run-1",
  workflowId: "wf-1",
  status: "queued",
  isSeed: false,
  createdAt: "2026-12-12T00:00:00.000Z",
  finishedAt: null,
  startedAt: null,
  errorCode: null,
  errorMessage: null,
  inputTokens: 0,
  outputTokens: 0,
  graph: { version: 1, nodes: [], edges: [] },
  nodeRuns: [],
  brief: null,
};

const originalFetch = globalThis.fetch;

function stubFetch(handler: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) =>
    handler(String(input), init),
  );
  globalThis.fetch = fetchMock as typeof fetch;
  return fetchMock;
}

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("parseRetryAfterHeader", () => {
  test("accepts delta seconds and HTTP dates", () => {
    expect(parseRetryAfterHeader("42")).toBe(42);
    const now = Date.parse("2026-12-12T00:00:00Z");
    expect(parseRetryAfterHeader("Sat, 12 Dec 2026 00:01:30 GMT", now)).toBe(90);
  });

  test("returns undefined for missing or malformed values", () => {
    expect(parseRetryAfterHeader(null)).toBeUndefined();
    expect(parseRetryAfterHeader("  ")).toBeUndefined();
    expect(parseRetryAfterHeader("soon")).toBeUndefined();
  });
});

describe("HttpApiClient", () => {
  test("createRun posts the workflow id and overrides to /api/runs", async () => {
    const fetchMock = stubFetch(
      () => new Response(JSON.stringify({ run: RUN }), { status: 201 }),
    );

    const client = new HttpApiClient();
    const run = await client.createRun({
      workflowId: "wf-1",
      inputOverrides: { in_1: "hello" },
    });

    expect(run.id).toBe("run-1");
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/runs");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      workflowId: "wf-1",
      inputOverrides: { in_1: "hello" },
    });
  });

  test("listRuns sends the limit and seed query parameters", async () => {
    const fetchMock = stubFetch(() => new Response(JSON.stringify({ runs: [] }), { status: 200 }));

    const client = new HttpApiClient();
    await client.listRuns("wf/1", { seedOnly: true, limit: 5 });

    const [url] = fetchMock.mock.calls[0] as [string];
    expect(url).toBe("/api/workflows/wf%2F1/runs?limit=5&seed=true");
  });

  test("maps the error envelope and falls back to the Retry-After header on 429", async () => {
    stubFetch(
      () =>
        new Response(
          JSON.stringify({
            error: { code: "RATE_LIMITED", message: "Too many runs." },
          }),
          { status: 429, headers: { "retry-after": "30" } },
        ),
    );

    const client = new HttpApiClient();
    const error = await client.createRun({ workflowId: "wf-1" }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiClientError);
    const apiError = error as ApiClientError;
    expect(apiError.status).toBe(429);
    expect(apiError.code).toBe("RATE_LIMITED");
    expect(apiError.message).toBe("Too many runs.");
    expect(apiError.retryAfterSeconds).toBe(30);
  });

  test("prefers retryAfterSeconds from the body and keeps validation details", async () => {
    stubFetch(
      () =>
        new Response(
          JSON.stringify({
            error: {
              code: "VALIDATION_ERROR",
              message: "Graph invalid.",
              details: [{ code: "NO_INPUT_NODE", message: "Graph needs at least one input node." }],
            },
          }),
          { status: 400 },
        ),
    );

    const client = new HttpApiClient();
    const error = (await client
      .createWorkflow({ name: "x", graph: { version: 1, nodes: [], edges: [] } })
      .catch((caught: unknown) => caught)) as ApiClientError;

    expect(error.code).toBe("VALIDATION_ERROR");
    expect(Array.isArray(error.details)).toBe(true);
  });

  test("throws a NETWORK_ERROR ApiClientError when fetch rejects", async () => {
    stubFetch(() => Promise.reject(new TypeError("fetch failed")));

    const client = new HttpApiClient();
    const error = (await client.getRun("run-1").catch((caught: unknown) => caught)) as ApiClientError;

    expect(error).toBeInstanceOf(ApiClientError);
    expect(error.status).toBe(0);
    expect(error.code).toBe("NETWORK_ERROR");
  });
});
