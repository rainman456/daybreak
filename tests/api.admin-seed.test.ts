import type { ApiDeps } from "../netlify/functions/lib/api/types";
import { createAdminSeedHandler } from "../netlify/functions/lib/api/admin-seed";
import { templates } from "../shared/templates";
import { createFakeDb } from "./fake-db";

const NOW = new Date("2026-12-12T12:00:00.000Z");
const ADMIN_TOKEN = "test-admin-token";
const SEED_URL = "http://localhost/api/admin/seed";

function setup(options: { adminToken?: string; runsDisabled?: boolean } = {}) {
  const fake = createFakeDb({ now: () => NOW });
  const triggered: { runId: string; origin: string }[] = [];
  const deps: ApiDeps = {
    db: fake.db,
    now: () => NOW,
    clientHashSalt: "salt",
    runsDisabled: options.runsDisabled ?? false,
    triggerRun: async (input) => {
      triggered.push(input);
    },
  };
  const handler = createAdminSeedHandler(deps, options.adminToken ?? ADMIN_TOKEN);
  const call = (body: unknown, token: string | null = ADMIN_TOKEN) =>
    handler(
      new Request(SEED_URL, {
        method: "POST",
        body: JSON.stringify(body),
        headers: {
          "content-type": "application/json",
          ...(token === null ? {} : { "x-admin-token": token }),
        },
      }),
    );
  return { fake, deps, triggered, call };
}

interface SeedResponse {
  upsertedSlugs: string[];
  seedRunIds: string[];
}

test("rejects a missing or wrong admin token", async () => {
  const { call } = setup();
  expect((await call({ templates: true, runs: false }, null)).status).toBe(401);
  expect((await call({ templates: true, runs: false }, "wrong")).status).toBe(401);
});

test("rejects token checks when ADMIN_TOKEN is not configured", async () => {
  const { call } = setup({ adminToken: "" });
  expect((await call({ templates: true, runs: false }, "")).status).toBe(401);
});

test("rejects an invalid body", async () => {
  const { call } = setup();
  expect((await call({ templates: true })).status).toBe(400);
});

test("upserts every template by slug idempotently", async () => {
  const { fake, call } = setup();

  const first = (await (await call({ templates: true, runs: false })).json()) as SeedResponse;
  const second = (await (await call({ templates: true, runs: false })).json()) as SeedResponse;

  expect(first.upsertedSlugs).toEqual(templates.map((template) => template.slug));
  expect(second.upsertedSlugs).toEqual(first.upsertedSlugs);
  expect(fake.workflows).toHaveLength(templates.length);
  expect(fake.workflows.every((row) => row.isTemplate)).toBe(true);
  expect(new Set(fake.workflows.map((row) => row.slug))).toEqual(
    new Set(templates.map((template) => template.slug)),
  );
});

test("creates seed runs through the executor and is idempotent without refreshRuns", async () => {
  const { fake, triggered, call } = setup();

  const first = (await (await call({ templates: true, runs: true })).json()) as SeedResponse;
  expect(first.seedRunIds).toHaveLength(templates.length);
  expect(triggered).toHaveLength(templates.length);
  expect(fake.runs.every((run) => run.isSeed)).toBe(true);
  expect(fake.runs.every((run) => run.status === "queued")).toBe(true);
  for (const run of fake.runs) {
    expect(run.nodeRuns.length).toBeGreaterThan(0);
    expect(run.nodeRuns.every((nodeRun) => nodeRun.status === "pending")).toBe(true);
  }
  expect(new Set(triggered.map((item) => item.runId))).toEqual(new Set(first.seedRunIds));
  expect(triggered[0].origin).toBe("http://localhost");

  const second = (await (await call({ templates: true, runs: true })).json()) as SeedResponse;
  expect(second.seedRunIds).toHaveLength(0);
  expect(triggered).toHaveLength(templates.length);
  expect(fake.runs).toHaveLength(templates.length);
});

test("refreshRuns creates a new seed run for each template", async () => {
  const { fake, call } = setup();
  await call({ templates: true, runs: true });
  const refreshed = (await (await call({ templates: true, runs: true, refreshRuns: true })).json()) as SeedResponse;

  expect(refreshed.seedRunIds).toHaveLength(templates.length);
  expect(fake.runs).toHaveLength(templates.length * 2);
});

test("seeds runs even when the runs kill switch is on", async () => {
  const { fake, call } = setup({ runsDisabled: true });
  const response = await call({ templates: true, runs: true });
  const body = (await response.json()) as SeedResponse;

  expect(response.status).toBe(200);
  expect(body.seedRunIds).toHaveLength(templates.length);
  expect(fake.runs).toHaveLength(templates.length);
});

test("seed runs are exempt from per-client and global limits", async () => {
  const { fake, deps } = setup();
  for (let index = 0; index < 10; index += 1) {
    fake.runs.push({
      ...(await fake.db.createRun({
        workflowId: crypto.randomUUID(),
        graphSnapshot: { version: 1, nodes: [], edges: [] },
        clientHash: "same-client",
        nodeRuns: [],
      })),
      status: "running",
    });
  }
  const handler = createAdminSeedHandler(deps, ADMIN_TOKEN);
  const response = await handler(
    new Request(SEED_URL, {
      method: "POST",
      body: JSON.stringify({ templates: true, runs: true }),
      headers: { "content-type": "application/json", "x-admin-token": ADMIN_TOKEN },
    }),
  );

  expect(response.status).toBe(200);
  expect(fake.runs.filter((run) => run.isSeed)).toHaveLength(templates.length);
});
