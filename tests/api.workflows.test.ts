import type { Graph } from "../shared/graph.schema";
import type { ApiDeps, FunctionContext } from "../netlify/functions/lib/api/types";
import { sha256Hex } from "../netlify/functions/lib/auth";
import { createWorkflowHandler } from "../netlify/functions/lib/api/workflow";
import { createWorkflowRunsHandler } from "../netlify/functions/lib/api/workflow-runs";
import { createWorkflowsHandler } from "../netlify/functions/lib/api/workflows";
import { createFakeDb, makeRunDetailRow, makeWorkflowRow, minimalGraph } from "./fake-db";

const NOW = new Date("2026-12-11T12:00:00.000Z");
const SALT = "test-salt";
const IP = "203.0.113.7";

interface WorkflowResponse {
  workflow: { id: string; name: string; slug: string | null; graph: Graph };
  editToken: string;
}

interface ErrorResponse {
  error: { code: string; message: string; details?: unknown; retryAfterSeconds?: number };
}

function setup() {
  const fake = createFakeDb({ now: () => NOW });
  const triggered: { runId: string; origin: string }[] = [];
  const deps: ApiDeps = {
    db: fake.db,
    now: () => NOW,
    clientHashSalt: SALT,
    runsDisabled: false,
    triggerRun: async (input) => {
      triggered.push(input);
    },
  };
  return { fake, deps, triggered };
}

function context(params: Record<string, string> = {}, ip: string | undefined = IP): FunctionContext {
  return { params, ip };
}

function request(
  method: string,
  url: string,
  body?: unknown,
  headers: Record<string, string> = {},
): Request {
  return new Request(url, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: { "content-type": "application/json", ...headers },
  });
}

async function createOne(deps: ApiDeps): Promise<WorkflowResponse> {
  const response = await createWorkflowsHandler(deps)(
    request("POST", "http://localhost/api/workflows", { name: "My workflow", graph: minimalGraph() }),
    context(),
  );
  expect(response.status).toBe(201);
  return (await response.json()) as WorkflowResponse;
}

test("creates a workflow, stores only hashes, and returns a one-time edit token", async () => {
  const { fake, deps } = setup();
  const created = await createOne(deps);

  expect(created.editToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
  const stored = fake.workflows[0];
  expect(stored.editTokenHash).toBe(sha256Hex(created.editToken));
  expect(stored.createdByClientHash).toBe(sha256Hex(`${SALT}${IP}`));
  expect(JSON.stringify(stored)).not.toContain(IP);
});

test("rejects an invalid graph with validation details", async () => {
  const { deps } = setup();
  const response = await createWorkflowsHandler(deps)(
    request("POST", "http://localhost/api/workflows", {
      name: "Broken",
      graph: { version: 1, nodes: [], edges: [] },
    }),
    context(),
  );

  expect(response.status).toBe(400);
  const body = (await response.json()) as ErrorResponse;
  expect(body.error.code).toBe("VALIDATION_ERROR");
  expect(Array.isArray(body.error.details)).toBe(true);
});

test("rejects an oversized request body", async () => {
  const { deps } = setup();
  const response = await createWorkflowsHandler(deps)(
    request("POST", "http://localhost/api/workflows", {
      name: "Huge",
      graph: minimalGraph(),
      padding: "a".repeat(110 * 1024),
    }),
    context(),
  );

  expect(response.status).toBe(400);
  const body = (await response.json()) as ErrorResponse;
  expect(body.error.code).toBe("VALIDATION_ERROR");
});

test("rate limits workflow creation per client", async () => {
  const { deps } = setup();
  for (let i = 0; i < 10; i += 1) await createOne(deps);

  const limited = await createWorkflowsHandler(deps)(
    request("POST", "http://localhost/api/workflows", { name: "Eleventh", graph: minimalGraph() }),
    context(),
  );
  expect(limited.status).toBe(429);
  expect(limited.headers.get("retry-after")).toBe("3600");
  const body = (await limited.json()) as ErrorResponse;
  expect(body.error.code).toBe("RATE_LIMITED");
  expect(body.error.retryAfterSeconds).toBe(3600);

  const otherClient = await createWorkflowsHandler(deps)(
    request("POST", "http://localhost/api/workflows", { name: "Other", graph: minimalGraph() }),
    context({}, "198.51.100.9"),
  );
  expect(otherClient.status).toBe(201);
});

test("lists workflows templates first and reads one by id or slug", async () => {
  const { fake, deps } = setup();
  const created = await createOne(deps);
  fake.workflows.push(
    makeWorkflowRow({ slug: "template-one", isTemplate: true, name: "Template" }),
  );

  const listResponse = await createWorkflowsHandler(deps)(
    request("GET", "http://localhost/api/workflows"),
    context(),
  );
  expect(listResponse.status).toBe(200);
  const list = (await listResponse.json()) as { workflows: { slug: string | null }[] };
  expect(list.workflows[0].slug).toBe("template-one");

  const byId = await createWorkflowHandler(deps)(
    request("GET", `http://localhost/api/workflows/${created.workflow.id}`),
    context({ id: created.workflow.id }),
  );
  expect(byId.status).toBe(200);

  const bySlug = await createWorkflowHandler(deps)(
    request("GET", "http://localhost/api/workflows/template-one"),
    context({ id: "template-one" }),
  );
  expect(bySlug.status).toBe(200);

  const missing = await createWorkflowHandler(deps)(
    request("GET", "http://localhost/api/workflows/nope"),
    context({ id: "nope" }),
  );
  expect(missing.status).toBe(404);
});

test("updates a workflow only with the right edit token", async () => {
  const { deps } = setup();
  const created = await createOne(deps);
  const url = `http://localhost/api/workflows/${created.workflow.id}`;
  const put = (headers: Record<string, string> = {}) =>
    createWorkflowHandler(deps)(
      request("PUT", url, { name: "Renamed" }, headers),
      context({ id: created.workflow.id }),
    );

  expect((await put()).status).toBe(403);
  expect((await put({ "x-edit-token": "wrong-token" })).status).toBe(403);

  const ok = await put({ "x-edit-token": created.editToken });
  expect(ok.status).toBe(200);
  const body = (await ok.json()) as { workflow: { name: string } };
  expect(body.workflow.name).toBe("Renamed");
});

test("templates are read-only", async () => {
  const { fake, deps } = setup();
  const template = makeWorkflowRow({ isTemplate: true, slug: "tpl" });
  fake.workflows.push(template);

  const response = await createWorkflowHandler(deps)(
    request("PUT", `http://localhost/api/workflows/${template.id}`, { name: "Nope" }, {
      "x-edit-token": "anything",
    }),
    context({ id: template.id }),
  );
  expect(response.status).toBe(403);
});

test("rejects an update without any updatable field", async () => {
  const { deps } = setup();
  const created = await createOne(deps);
  const response = await createWorkflowHandler(deps)(
    request("PUT", `http://localhost/api/workflows/${created.workflow.id}`, {}, {
      "x-edit-token": created.editToken,
    }),
    context({ id: created.workflow.id }),
  );
  expect(response.status).toBe(400);
});

test("lists workflow runs with limit and seed filters", async () => {
  const { fake, deps } = setup();
  const created = await createOne(deps);
  const workflowId = created.workflow.id;
  fake.runs.push(
    makeRunDetailRow({ workflowId, isSeed: false, createdAt: "2026-12-11T10:00:00.000Z" }),
    makeRunDetailRow({ workflowId, isSeed: true, createdAt: "2026-12-11T11:00:00.000Z" }),
  );

  const call = (query = "") =>
    createWorkflowRunsHandler(deps)(
      request("GET", `http://localhost/api/workflows/${workflowId}/runs${query}`),
      context({ id: workflowId }),
    );

  const all = (await (await call()).json()) as { runs: { isSeed: boolean }[] };
  expect(all.runs).toHaveLength(2);
  expect(all.runs[0].isSeed).toBe(true);

  const seed = (await (await call("?seed=true")).json()) as { runs: { isSeed: boolean }[] };
  expect(seed.runs).toHaveLength(1);
  expect(seed.runs[0].isSeed).toBe(true);

  const noSeed = (await (await call("?seed=false")).json()) as { runs: { isSeed: boolean }[] };
  expect(noSeed.runs).toHaveLength(1);
  expect(noSeed.runs[0].isSeed).toBe(false);

  const limited = (await (await call("?limit=1")).json()) as { runs: unknown[] };
  expect(limited.runs).toHaveLength(1);

  expect((await call("?limit=0")).status).toBe(400);
});

test("returns 404 for unknown workflows in the runs list", async () => {
  const { deps } = setup();
  const response = await createWorkflowRunsHandler(deps)(
    request("GET", `http://localhost/api/workflows/${crypto.randomUUID()}/runs`),
    context({ id: crypto.randomUUID() }),
  );
  expect(response.status).toBe(404);
});
