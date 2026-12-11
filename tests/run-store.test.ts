import { executeRun, type Clock } from "../shared/engine/execute-run";
import type { ModelClient } from "../shared/engine/model";
import type { LogFields } from "../netlify/functions/lib/logger";
import { withRunLogging } from "../netlify/functions/lib/logging-store";
import { createDatabaseRunStore } from "../netlify/functions/lib/run-store";
import { createFakeDb, makeWorkflowRow, minimalGraph } from "./fake-db";

const NOW = new Date("2026-12-11T12:00:00.000Z");
const clock: Clock = { now: () => NOW, sleep: async () => {} };

function fakeModel(): ModelClient {
  return async (req) => {
    if (req.system.includes("You write the final team brief")) {
      return {
        text: '{"segments":[{"text":"the brief","sources":["ai1"]}]}',
        inputTokens: 7,
        outputTokens: 3,
      };
    }
    return { text: "model output", inputTokens: 5, outputTokens: 2 };
  };
}

async function queuedRun() {
  const fake = createFakeDb({ now: () => NOW });
  const workflow = makeWorkflowRow();
  fake.workflows.push(workflow);
  const run = await fake.db.createRun({
    workflowId: workflow.id,
    graphSnapshot: minimalGraph(),
    clientHash: null,
    nodeRuns: [
      { nodeId: "in1", nodeType: "input", label: "Input", upstreamNodeIds: [] },
      { nodeId: "ai1", nodeType: "ai", label: "AI", upstreamNodeIds: ["in1"] },
      { nodeId: "brief1", nodeType: "brief", label: "Brief", upstreamNodeIds: ["ai1"] },
    ],
  });
  return { fake, run };
}

test("the database-backed store persists every transition of a run", async () => {
  const { fake, run } = await queuedRun();
  const store = createDatabaseRunStore(fake.db, { model: "claude-haiku-5-5" });

  const result = await executeRun(
    { id: run.id, graphSnapshot: run.graphSnapshot },
    { model: fakeModel(), store, clock },
  );

  expect(result.status).toBe("succeeded");
  const stored = fake.runs[0];
  expect(stored.status).toBe("succeeded");
  expect(stored.inputTokens).toBe(12);
  expect(stored.outputTokens).toBe(5);
  expect(stored.finishedAt).toBe(NOW.toISOString());
  expect(stored.nodeRuns).toHaveLength(3);
  for (const nodeRun of stored.nodeRuns) {
    expect(nodeRun.status).toBe("succeeded");
    expect(nodeRun.finishedAt).toBe(NOW.toISOString());
  }
  expect(stored.nodeRuns.find((nodeRun) => nodeRun.nodeId === "ai1")?.model).toBe(
    "claude-haiku-5-5",
  );
});

test("a claimed run cannot be executed twice and node runs are not duplicated", async () => {
  const { fake, run } = await queuedRun();
  const store = createDatabaseRunStore(fake.db);
  const deps = { model: fakeModel(), store, clock };

  expect((await executeRun({ id: run.id, graphSnapshot: run.graphSnapshot }, deps)).executed).toBe(
    true,
  );
  const second = await executeRun({ id: run.id, graphSnapshot: run.graphSnapshot }, deps);

  expect(second.executed).toBe(false);
  expect(fake.runs[0].nodeRuns).toHaveLength(3);
  expect(fake.runs[0].inputTokens).toBe(12);
});

test("structured logs carry only the allowed fields and no output text", async () => {
  const { fake, run } = await queuedRun();
  const logs: { event: string; fields: LogFields }[] = [];
  const store = withRunLogging(createDatabaseRunStore(fake.db), (event, fields) =>
    logs.push({ event, fields }),
  );

  await executeRun(
    { id: run.id, graphSnapshot: run.graphSnapshot },
    { model: fakeModel(), store, clock },
  );

  const allowed = new Set([
    "runId",
    "nodeId",
    "status",
    "durationMs",
    "inputTokens",
    "outputTokens",
    "errorCode",
  ]);
  for (const { fields } of logs) {
    for (const key of Object.keys(fields)) expect(allowed.has(key)).toBe(true);
  }
  expect(logs.some(({ event }) => event === "run_finished")).toBe(true);

  const serialized = JSON.stringify(logs);
  expect(serialized).not.toContain("model output");
  expect(serialized).not.toContain("the brief");
});
