import { describe, expect, test } from "vitest";
import { MockApiClient } from "../src/api/MockApiClient";

describe("MockApiClient", () => {
  test(
    "simulates a template run to completion and honors the DEGRADE trigger",
    async () => {
      const client = new MockApiClient();
      const workflow = await client.getWorkflow("standup-digest");
      const created = await client.createRun({
        workflowId: workflow.id,
        inputOverrides: { in_alex: "DEGRADE standup notes" },
      });
      expect(created.status).toBe("queued");

      let detail = created;
      const deadline = Date.now() + 15000;
      while ((detail.status === "queued" || detail.status === "running") && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 250));
        detail = await client.getRun(created.id);
      }

      expect(detail.status).toBe("succeeded");
      expect(detail.brief?.provenanceDegraded).toBe(true);
      expect(detail.brief?.segments.some((segment) => segment.sources.length === 0)).toBe(true);
      expect(detail.nodeRuns.every((nodeRun) => nodeRun.status === "succeeded")).toBe(true);
    },
    25000,
  );
});
