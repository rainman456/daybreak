import type { Graph } from "../graph.schema";
import { layoutGraph } from "../graph.layout";

const origin = { x: 0, y: 0 };

export const meetingActions: Graph = layoutGraph({
  version: 1,
  nodes: [
    {
      id: "in_transcript",
      type: "input",
      position: origin,
      data: {
        label: "Meeting transcript",
        text: `Product sync, Tuesday. Attendees: Jordan (product), Mei (engineering), Carlos (design), Ruth (support).

Jordan: Let's start with the pricing page. Are we still launching the new tiers on the 20th?
Mei: Engineering can make the 20th if the billing migration is finished by next Wednesday. Right now it is half done.
Jordan: Okay, so the migration is the critical path. Mei, can you own that and give us a status on Friday?
Mei: Yes, I'll post a status on Friday.
Carlos: The new pricing page designs are done, but I need final tier names from Jordan before I can export the assets.
Jordan: We decided on Starter, Team and Business. I'll confirm the Business price by tomorrow.
Carlos: Great, then I'll export assets the day after Jordan confirms.
Ruth: Support is getting about ten tickets a week asking for annual billing. Should we mention it at launch?
Jordan: Annual billing is not in scope for the 20th. Let's decide on it after launch. Ruth, please collect the ticket examples so we can size it.
Ruth: Will do, I'll have the examples by the end of next week.
Jordan: One more thing. We agreed to drop the old Enterprise plan page from the site on launch day. Carlos, please make sure it redirects.
Carlos: Sure, I'll add that to the launch checklist.`,
      },
    },
    {
      id: "ai_tasks",
      type: "ai",
      position: origin,
      data: {
        label: "Action items",
        prompt:
          'Extract every action item. For each one give: the task, the owner, the due date or deadline exactly as stated (write "not stated" if there is none) and any dependency. One bullet per action item.',
        maxTokens: 500,
      },
    },
    {
      id: "ai_decisions",
      type: "ai",
      position: origin,
      data: {
        label: "Decisions",
        prompt:
          'List every decision the group made, and every item explicitly deferred to later. Use two short bullet lists with the headings "Decided" and "Deferred".',
        maxTokens: 400,
      },
    },
    {
      id: "ai_followup",
      type: "ai",
      position: origin,
      data: {
        label: "Follow-up message",
        prompt:
          "Draft a short follow-up message to all attendees summarizing the decisions and listing each action item with its owner and deadline. Keep it under 150 words and do not add information that is not in the material.",
        maxTokens: 500,
      },
    },
    {
      id: "brief",
      type: "brief",
      position: origin,
      data: {
        label: "Meeting summary",
        prompt:
          "Write the meeting summary. First the key decisions, then the action items grouped by owner, then the risks to the launch date. One item per segment, each under 220 characters.",
        maxTokens: 900,
      },
    },
  ],
  edges: [
    { id: "e_transcript_tasks", source: "in_transcript", target: "ai_tasks" },
    { id: "e_transcript_decisions", source: "in_transcript", target: "ai_decisions" },
    { id: "e_tasks_followup", source: "ai_tasks", target: "ai_followup" },
    { id: "e_decisions_followup", source: "ai_decisions", target: "ai_followup" },
    { id: "e_tasks_brief", source: "ai_tasks", target: "brief" },
    { id: "e_decisions_brief", source: "ai_decisions", target: "brief" },
    { id: "e_followup_brief", source: "ai_followup", target: "brief" },
  ],
});
