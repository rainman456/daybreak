import type { Graph } from "../graph.schema";
import { standupDigest } from "./standup-digest";
import { inboxTriage } from "./inbox-triage";
import { meetingActions } from "./meeting-actions";
import { yearInReview } from "./year-in-review";

export interface TemplateDefinition {
  slug: string;
  name: string;
  description: string;
  graph: Graph;
}

export const templates: TemplateDefinition[] = [
  {
    slug: "standup-digest",
    name: "Standup digest",
    description:
      "Turn three standup updates into a morning brief of blockers, wins and upcoming dates.",
    graph: standupDigest,
  },
  {
    slug: "inbox-triage",
    name: "Inbox triage",
    description:
      "Classify incoming messages by urgency, draft replies for the urgent ones and produce a prioritized list.",
    graph: inboxTriage,
  },
  {
    slug: "meeting-actions",
    name: "Meeting to actions",
    description:
      "Extract decisions and action items from a meeting transcript and draft the follow-up message.",
    graph: meetingActions,
  },
  {
    slug: "year-in-review",
    name: "Year in review",
    description:
      "Turn the year's shipped work, reading and lessons into a cited retrospective brief.",
    graph: yearInReview,
  },
];
