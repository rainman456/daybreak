import { MAX_NODES } from "../limits";
import { upstreamOf } from "../graph.utils";
import { validateGraph } from "../graph.validate";
import { templates } from "../templates";

const expectedBriefUpstreams: Record<string, string[]> = {
  "standup-digest": ["ai_blockers", "ai_wins"],
  "inbox-triage": ["ai_classify", "ai_drafts"],
  "meeting-actions": ["ai_decisions", "ai_followup", "ai_tasks"],
};

test("there are three templates with unique slugs", () => {
  expect(templates).toHaveLength(3);
  expect(new Set(templates.map((template) => template.slug)).size).toBe(3);
});

for (const template of templates) {
  test(`${template.slug} validates with zero issues`, () => {
    expect(validateGraph(template.graph)).toEqual([]);
  });

  test(`${template.slug} has exactly one brief, at least one input and no more than ${MAX_NODES} nodes`, () => {
    expect(template.graph.nodes.filter((node) => node.type === "brief")).toHaveLength(1);
    expect(template.graph.nodes.some((node) => node.type === "input")).toBe(true);
    expect(template.graph.nodes.length).toBeLessThanOrEqual(MAX_NODES);
  });

  test(`${template.slug} brief cites only its listed direct upstream nodes`, () => {
    const brief = template.graph.nodes.find((node) => node.type === "brief");
    expect(brief).toBeDefined();
    expect(upstreamOf(template.graph, brief!.id)).toEqual(expectedBriefUpstreams[template.slug]);
  });
}
