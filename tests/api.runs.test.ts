import type { Graph } from "../shared/graph.schema";
import type { ApiDeps, FunctionContext } from "../netlify/functions/lib/api/types";
import { sha256Hex } from "../netlify/functions/lib/auth";
import { createRunHandler } from "../netlify/functions/lib/api/run";
import { createRunsHandler } from "../netlify/functions/lib/api/runs";
import { createFakeDb, makeRunDetailRow, makeWorkflowRow } from "./fake-db";

const NOW = new Date("2026-12-11T12:00:00.000Z");
const SALT = "test-salt";
const IP = "203.0.113.7";

interface RunResponse {
  run: {
    id: string;
    workflowId: string;
    status: string;
    isSeed: boolean;
    graph: Graph;
    brief: unknown;
    errorCode: string | null;
    nodeRuns: { nodeId: string; status: string; upstreamNodeIds: string[] }[];
  };
}

interface ErrorResponse {
  error: { code: string; retryAfterSeconds?: number };
}

function setup(options: { runsDisabled?: boolean } = {}) {
  const fake = createFakeDb({ now: () => NOW });
  const triggered: { runId: string; origin: string }[] = [];
  const deps: ApiDeps = {
    db: fake.db,
    now: () => NOW,
    clientHashSalt: SALT,
    runsDisabled: options.runsDisabled ?? false,
    triggerRun: async (input) => {
      triggered.push(input);
    },
  };
  return { fake, deps, triggered };
}

function context(ip: string | undefined = IP): FunctionContext {
  return { params: {}, ip };
}

function request(body?: unknown): Request {
  return new Request("http://localhost/api/runs", {
    method: "POST",
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });
}

function postRun(deps: ApiDeps, body: unknown, ip?: string): Promise<Response> {
  return createRunsHandler(deps)(request(body), context(ip));
}

test("creates a queued run with pending node runs and triggers the executor", async () => {
  const { fake, deps, triggered } = setup();
  const workflow = makeWorkflowRow();
  fake.workflows.push(workflow);

  const response = await postRun(deps, { workflowId: workflow.id });
  expect(response.status).toBe(201);

  const body = (await response.json()) as RunResponse;
  expect(body.run.status).toBe("queued");
  expect(body.run.nodeRuns.map((nodeRun) => nodeRun.status)).toEqual([
    "pending",
    "pending",
    "pending",
  ]);
  expect(body.run.nodeRuns.map((nodeRun) => nodeRun.nodeId)).toEqual(["in1", "ai1", "brief1"]);
  expect(body.run.nodeRuns.find((nodeRun) => nodeRun.nodeId === "brief1")?.upstreamNodeIds).toEqual([
    "ai1",
  ]);
  expect(triggered).toEqual([{ runId: body.run.id, origin: "http://localhost" }]);
});

test("returns 404 for an unknown workflow", async () => {
  const { deps } = setup();
  const response = await postRun(deps, { workflowId: crypto.randomUUID() });
  expect(response.status).toBe(404);
});

test("returns 503 when runs are disabled, without creating or triggering a run", async () => {
  const { fake, deps, triggered } = setup({ runsDisabled: true });
  fake.workflows.push(makeWorkflowRow());

  const response = await postRun(deps, { workflowId: fake.workflows[0].id });
  expect(response.status).toBe(503);
  expect(((await response.json()) as ErrorResponse).error.code).toBe("RUNS_DISABLED");
  expect(fake.runs).toHaveLength(0);
  expect(triggered).toHaveLength(0);
});

test("applies input overrides and rejects overrides that break validation", async () => {
  const { fake, deps } = setup();
  const workflow = makeWorkflowRow();
  fake.workflows.push(workflow);

  const overridden = await postRun(deps, {
    workflowId: workflow.id,
    inputOverrides: { in1: "new text", ghost: "ignored" },
  });
  expect(overridden.status).toBe(201);
  const body = (await overridden.json()) as RunResponse;
  const inputNode = body.run.graph.nodes.find((node) => node.id === "in1");
  expect(inputNode?.type === "input" && inputNode.data.text).toBe("new text");

  const invalid = await postRun(deps, { workflowId: workflow.id, inputOverrides: { in1: "" } });
  expect(invalid.status).toBe(400);
  expect(((await invalid.json()) as ErrorResponse).error.code).toBe("VALIDATION_ERROR");
});

test("enforces the per-client run limit with Retry-After", async () => {
  const { fake, deps } = setup();
  fake.workflows.push(makeWorkflowRow());
  const clientHash = sha256Hex(`${SALT}${IP}`);
  for (let i = 0; i < 8; i += 1) {
    fake.runs.push(
      makeRunDetailRow({
        clientHash,
        status: "succeeded",
        createdAt: new Date(NOW.getTime() - 10 * 60 * 1000).toISOString(),
      }),
    );
  }

  const response = await postRun(deps, { workflowId: fake.workflows[0].id });
  expect(response.status).toBe(429);
  expect(response.headers.get("retry-after")).toBe("3000");
  const body = (await response.json()) as ErrorResponse;
  expect(body.error.code).toBe("RATE_LIMITED");
  expect(body.error.retryAfterSeconds).toBe(3000);

  const otherClient = await postRun(deps, { workflowId: fake.workflows[0].id }, "198.51.100.9");
  expect(otherClient.status).toBe(201);
});

test("enforces the global in-flight limit but ignores runs older than ten minutes", async () => {
  const { fake, deps } = setup();
  fake.workflows.push(makeWorkflowRow());
  for (let i = 0; i < 10; i += 1) {
    fake.runs.push(
      makeRunDetailRow({
        clientHash: `client-${i}`,
        status: "queued",
        createdAt: new Date(NOW.getTime() - 60 * 1000).toISOString(),
      }),
    );
  }

  const limited = await postRun(deps, { workflowId: fake.workflows[0].id });
  expect(limited.status).toBe(429);
  expect(((await limited.json()) as ErrorResponse).error.retryAfterSeconds).toBe(60);

  for (const run of fake.runs) {
    run.createdAt = new Date(NOW.getTime() - 11 * 60 * 1000).toISOString();
  }
  const allowed = await postRun(deps, { workflowId: fake.workflows[0].id });
  expect(allowed.status).toBe(201);
});

test("lazily fails a run stuck for more than ten minutes when it is read", async () => {
  const { fake, deps } = setup();
  const stale = makeRunDetailRow({
    status: "queued",
    createdAt: new Date(NOW.getTime() - 11 * 60 * 1000).toISOString(),
  });
  fake.runs.push(stale);

  const response = await createRunHandler(deps)(
    new Request(`http://localhost/api/runs/${stale.id}`),
    { params: { id: stale.id }, ip: IP },
  );

  expect(response.status).toBe(200);
  const body = (await response.json()) as RunResponse;
  expect(body.run.status).toBe("failed");
  expect(body.run.errorCode).toBe("TIMEOUT");
  expect(fake.runs[0].status).toBe("failed");
  expect(fake.runs[0].errorCode).toBe("TIMEOUT");
});

test("reads a run back with no-store, and 404s for unknown or malformed ids", async () => {
  const { fake, deps } = setup();
  fake.workflows.push(makeWorkflowRow());
  const created = (await (
    await postRun(deps, { workflowId: fake.workflows[0].id })
  ).json()) as RunResponse;

  const read = await createRunHandler(deps)(
    new Request(`http://localhost/api/runs/${created.run.id}`),
    { params: { id: created.run.id }, ip: IP },
  );
  expect(read.status).toBe(200);
  expect(read.headers.get("cache-control")).toBe("no-store");
  const body = (await read.json()) as RunResponse;
  expect(body.run.id).toBe(created.run.id);
  expect(body.run.status).toBe("queued");

  const unknown = await createRunHandler(deps)(
    new Request(`http://localhost/api/runs/${crypto.randomUUID()}`),
    { params: { id: crypto.randomUUID() }, ip: IP },
  );
  expect(unknown.status).toBe(404);

  const malformed = await createRunHandler(deps)(new Request("http://localhost/api/runs/nope"), {
    params: { id: "nope" },
    ip: IP,
  });
  expect(malformed.status).toBe(404);
});

test("run detail keeps the graph snapshot after the workflow is edited", async () => {
  const { fake, deps } = setup();
  const workflow = makeWorkflowRow();
  fake.workflows.push(workflow);

  const created = (await (
    await postRun(deps, { workflowId: workflow.id })
  ).json()) as RunResponse;
  const snapshot = created.run.graph;

  fake.workflows[0].graph = {
    version: 1,
    nodes: [
      {
        id: "in1",
        type: "input",
        position: { x: 0, y: 0 },
        data: { label: "Edited input", text: "changed later" },
      },
    ],
    edges: [],
  };

  const read = await createRunHandler(deps)(
    new Request(`http://localhost/api/runs/${created.run.id}`),
    { params: { id: created.run.id }, ip: IP },
  );
  const body = (await read.json()) as RunResponse;
  expect(body.run.graph).toEqual(snapshot);
  expect(body.run.graph.nodes.map((node) => node.id)).toEqual(["in1", "ai1", "brief1"]);
});
