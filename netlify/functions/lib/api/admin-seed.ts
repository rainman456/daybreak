import { z } from "zod";
import { layoutGraph } from "../../../../shared/graph.layout";
import { upstreamOf } from "../../../../shared/graph.utils";
import { templates } from "../../../../shared/templates";
import { constantTimeEqual } from "../auth";
import { apiError, json, notFound, readJsonBody } from "../http";
import type { ApiDeps } from "./types";

const adminSeedBody = z.object({
  templates: z.boolean(),
  runs: z.boolean(),
  refreshRuns: z.boolean().optional(),
});

function hasValidAdminToken(req: Request, adminToken: string): boolean {
  const provided = req.headers.get("x-admin-token") ?? "";
  return adminToken.length > 0 && constantTimeEqual(provided, adminToken);
}

export function createAdminSeedHandler(deps: ApiDeps, adminToken: string) {
  return async (req: Request): Promise<Response> => {
    if (req.method !== "POST") return notFound();
    if (!hasValidAdminToken(req, adminToken)) {
      return apiError(401, "UNAUTHORIZED", "Missing or invalid admin token.");
    }

    const body = await readJsonBody(req, adminSeedBody);
    if (!body.ok) return body.response;

    const upsertedSlugs: string[] = [];
    const seedRunIds: string[] = [];

    if (body.data.templates) {
      for (const template of templates) {
        await deps.db.upsertTemplate({
          slug: template.slug,
          name: template.name,
          description: template.description,
          graph: layoutGraph(template.graph),
        });
        upsertedSlugs.push(template.slug);
      }
    }

    // Seed runs deliberately bypass POST /api/runs: no rate limits and no
    // DAYBREAK_DISABLE_RUNS kill switch, exactly like the spec requires.
    if (body.data.runs) {
      for (const template of templates) {
        const workflow = await deps.db.getWorkflow(template.slug);
        if (!workflow) continue;
        if (!body.data.refreshRuns && (await deps.db.hasSeedRun(workflow.id))) continue;

        const graph = workflow.graph;
        const detail = await deps.db.createRun({
          workflowId: workflow.id,
          graphSnapshot: graph,
          clientHash: null,
          isSeed: true,
          nodeRuns: graph.nodes.map((node) => ({
            nodeId: node.id,
            nodeType: node.type,
            label: node.data.label,
            upstreamNodeIds: upstreamOf(graph, node.id),
          })),
        });
        seedRunIds.push(detail.id);
        await deps.triggerRun({ runId: detail.id, origin: new URL(req.url).origin });
      }
    }

    return json({ upsertedSlugs, seedRunIds });
  };
}
