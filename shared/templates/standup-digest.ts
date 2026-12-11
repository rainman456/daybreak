import type { Graph } from "../graph.schema";
import { layoutGraph } from "../graph.layout";

const origin = { x: 0, y: 0 };

export const standupDigest: Graph = layoutGraph({
  version: 1,
  nodes: [
    {
      id: "in_alex",
      type: "input",
      position: origin,
      data: {
        label: "Alex (backend)",
        text: "Yesterday: finished the webhook retry logic and merged PR #212. Today: load-testing the checkout endpoint. Blocked: still waiting on staging database credentials from DevOps, requested on Tuesday. Note: the load test needs the staging database, so it cannot start until the credentials arrive.",
      },
    },
    {
      id: "in_priya",
      type: "input",
      position: origin,
      data: {
        label: "Priya (frontend)",
        text: "Yesterday: shipped the new onboarding flow behind a feature flag. Today: fixing the three accessibility issues found in last week's audit. No blockers. Heads up: Friday's customer demo needs the final onboarding copy from marketing, and I have not received it yet.",
      },
    },
    {
      id: "in_sam",
      type: "input",
      position: origin,
      data: {
        label: "Sam (QA)",
        text: "Yesterday: regression pass on release 4.2. Found two critical bugs in the refund flow, tickets filed. Today: retesting once Alex's fix lands. Blocked: the shared test environment resets overnight and I lost two hours of setup. Release 4.2 is planned for next Monday.",
      },
    },
    { id: "join_updates", type: "join", position: origin, data: { label: "All updates" } },
    {
      id: "ai_blockers",
      type: "ai",
      position: origin,
      data: {
        label: "Blockers",
        prompt:
          "List every blocker mentioned in the updates. For each one give: who is blocked, what they are waiting on, who can unblock it, and what work is delayed as a result. One bullet per blocker. If an update implies a blocker without stating it, include it and say it is implied.",
        maxTokens: 400,
      },
    },
    {
      id: "ai_wins",
      type: "ai",
      position: origin,
      data: {
        label: "Wins and dates",
        prompt:
          'List the completed work (wins) and every upcoming date or deadline mentioned in the updates. Use two short bullet lists with the headings "Wins" and "Upcoming dates". Do not invent dates.',
        maxTokens: 400,
      },
    },
    {
      id: "brief",
      type: "brief",
      position: origin,
      data: {
        label: "Morning brief",
        prompt:
          "Write the team's morning brief. Lead with blockers that need someone to act today, naming the person who can unblock each. Then list the most important wins. Finish with upcoming dates and anything at risk of missing them. One item per segment, each under 220 characters, plain language.",
        maxTokens: 900,
      },
    },
  ],
  edges: [
    { id: "e_alex_join", source: "in_alex", target: "join_updates" },
    { id: "e_priya_join", source: "in_priya", target: "join_updates" },
    { id: "e_sam_join", source: "in_sam", target: "join_updates" },
    { id: "e_join_blockers", source: "join_updates", target: "ai_blockers" },
    { id: "e_join_wins", source: "join_updates", target: "ai_wins" },
    { id: "e_blockers_brief", source: "ai_blockers", target: "brief" },
    { id: "e_wins_brief", source: "ai_wins", target: "brief" },
  ],
});
