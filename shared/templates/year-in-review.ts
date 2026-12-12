import type { Graph } from "../graph.schema";
import { layoutGraph } from "../graph.layout";

const origin = { x: 0, y: 0 };

export const yearInReview: Graph = layoutGraph({
  version: 1,
  nodes: [
    {
      id: "in_shipped",
      type: "input",
      position: origin,
      data: {
        label: "Shipped this year",
        text: `Q1: shipped the audit log export and the new billing portal.
Q2: moved the ingestion pipeline to queue-based workers, p95 dropped from 2.4s to 640ms.
Q3: launched team permissions and the mobile beta.
Q4: rebuilt the pricing page and closed 31 of 40 reliability tickets.`,
      },
    },
    {
      id: "in_read",
      type: "input",
      position: origin,
      data: {
        label: "Read this year",
        text: `Books: Designing Data-Intensive Applications (twice), The Staff Engineer's Path, Shape Up.
Papers: about 18, mostly on retrieval evaluation; the most useful was "Judging LLM-as-a-Judge".
Also worked through the Postgres internals series.`,
      },
    },
    {
      id: "in_learned",
      type: "input",
      position: origin,
      data: {
        label: "Learned this year",
        text: `Lessons: small migrations beat rewrites; write the runbook before the incident; saying no to two features is why Q3 shipped on time; reviews go faster when the diff includes a screenshot.
Next year: get better at pricing decisions and at delegation.`,
      },
    },
    {
      id: "join_year",
      type: "join",
      position: origin,
      data: {
        label: "The whole year",
      },
    },
    {
      id: "ai_themes",
      type: "ai",
      position: origin,
      data: {
        label: "Recurring themes",
        prompt:
          "Find the recurring themes across the shipped work, the reading and the lessons. For each theme, name it in a few words and cite the specific items from the inputs that support it. Three to five themes, one bullet each.",
        maxTokens: 400,
      },
    },
    {
      id: "ai_highlights",
      type: "ai",
      position: origin,
      data: {
        label: "Highlights",
        prompt:
          "Pick the most significant items of the year: two shipped projects, two reads and two lessons. For each, say what it was, why it mattered and which input item it comes from. One bullet per highlight.",
        maxTokens: 400,
      },
    },
    {
      id: "brief",
      type: "brief",
      position: origin,
      data: {
        label: "Year in review",
        prompt:
          "Write the year in review. Lead with the themes that connect shipped work, reading and lessons. Then the highlights. Finish with what to carry into next year. One item per segment, each under 220 characters, plain language.",
        maxTokens: 900,
      },
    },
  ],
  edges: [
    { id: "e_shipped_join", source: "in_shipped", target: "join_year" },
    { id: "e_read_join", source: "in_read", target: "join_year" },
    { id: "e_learned_join", source: "in_learned", target: "join_year" },
    { id: "e_join_themes", source: "join_year", target: "ai_themes" },
    { id: "e_join_highlights", source: "join_year", target: "ai_highlights" },
    { id: "e_themes_brief", source: "ai_themes", target: "brief" },
    { id: "e_highlights_brief", source: "ai_highlights", target: "brief" },
  ],
});
