import type { Graph } from "../graph.schema";
import { layoutGraph } from "../graph.layout";

const origin = { x: 0, y: 0 };

export const inboxTriage: Graph = layoutGraph({
  version: 1,
  nodes: [
    {
      id: "in_messages",
      type: "input",
      position: origin,
      data: {
        label: "Incoming messages",
        text: `Message 1 — Dana (Acme Corp): Our dashboard has been down since 8am and our CEO is presenting to the board at 11. Please call me as soon as you read this.

Message 2 — Leo (freelancer): Could I get a copy of the March invoice? No rush at all.

Message 3 — Mira (BrightCo): We are interested in the team plan for about 40 seats. Could someone send pricing and a demo slot this week?

Message 4 — Tom (newsletter reader): Just letting you know your last email landed in my spam folder. Thought you would want to know.

Message 5 — Ines (Northwind): The export feature drops rows whose names contain accents. We found 12 affected customers. Not urgent, but it is embarrassing in front of our clients.`,
      },
    },
    {
      id: "ai_classify",
      type: "ai",
      position: origin,
      data: {
        label: "Classify",
        prompt:
          'For each numbered message, output one bullet in the form: "Message N — urgency (critical, high, normal or low) — category (outage, sales, billing, bug, feedback or other) — one-sentence reason". Base urgency on business impact and time pressure stated in the message.',
        maxTokens: 500,
      },
    },
    {
      id: "ai_drafts",
      type: "ai",
      position: origin,
      data: {
        label: "Draft replies",
        prompt:
          "Using the classification and the original messages, write a short, professional reply draft for every message rated critical or high, and for any sales enquiry. Label each draft with the message number and sender. Do not promise anything that is not stated in the messages.",
        maxTokens: 600,
      },
    },
    {
      id: "brief",
      type: "brief",
      position: origin,
      data: {
        label: "Priority list",
        prompt:
          "Produce a prioritized action list for the person handling this inbox, most urgent first. Each segment is one action: who to respond to, what to do and by when if a time is stated. Mention low-priority messages in one final segment.",
        maxTokens: 900,
      },
    },
  ],
  edges: [
    { id: "e_messages_classify", source: "in_messages", target: "ai_classify" },
    { id: "e_messages_drafts", source: "in_messages", target: "ai_drafts" },
    { id: "e_classify_drafts", source: "ai_classify", target: "ai_drafts" },
    { id: "e_classify_brief", source: "ai_classify", target: "brief" },
    { id: "e_drafts_brief", source: "ai_drafts", target: "brief" },
  ],
});
