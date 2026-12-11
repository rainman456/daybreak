# SPEC — Seeded templates

Three templates ship with the product. They are stored as TypeScript data in `shared/templates/` (one file each plus an `index.ts`), conform to `SPEC-GRAPH-ENGINE.md`, and must pass `validateGraph` with zero issues (this is a unit test).

- `position` is not specified here; the seed code assigns positions with `layoutGraph`.
- Node ids below are final. Prompts are final text and must be copied verbatim.
- All sample inputs are fictional.
- Every `brief` node cites only its direct upstream nodes.

---

## 1. Standup digest

- slug: `standup-digest`
- name: `Standup digest`
- description: `Turn three standup updates into a morning brief of blockers, wins and upcoming dates.`

### Nodes

| id | type | label |
|---|---|---|
| `in_alex` | input | Alex (backend) |
| `in_priya` | input | Priya (frontend) |
| `in_sam` | input | Sam (QA) |
| `join_updates` | join | All updates |
| `ai_blockers` | ai | Blockers |
| `ai_wins` | ai | Wins and dates |
| `brief` | brief | Morning brief |

### Edges

`in_alex→join_updates`, `in_priya→join_updates`, `in_sam→join_updates`, `join_updates→ai_blockers`, `join_updates→ai_wins`, `ai_blockers→brief`, `ai_wins→brief`

### Input texts

`in_alex`:
```
Yesterday: finished the webhook retry logic and merged PR #212. Today: load-testing the checkout endpoint. Blocked: still waiting on staging database credentials from DevOps, requested on Tuesday. Note: the load test needs the staging database, so it cannot start until the credentials arrive.
```

`in_priya`:
```
Yesterday: shipped the new onboarding flow behind a feature flag. Today: fixing the three accessibility issues found in last week's audit. No blockers. Heads up: Friday's customer demo needs the final onboarding copy from marketing, and I have not received it yet.
```

`in_sam`:
```
Yesterday: regression pass on release 4.2. Found two critical bugs in the refund flow, tickets filed. Today: retesting once Alex's fix lands. Blocked: the shared test environment resets overnight and I lost two hours of setup. Release 4.2 is planned for next Monday.
```

### Prompts

`ai_blockers` (maxTokens 400):
```
List every blocker mentioned in the updates. For each one give: who is blocked, what they are waiting on, who can unblock it, and what work is delayed as a result. One bullet per blocker. If an update implies a blocker without stating it, include it and say it is implied.
```

`ai_wins` (maxTokens 400):
```
List the completed work (wins) and every upcoming date or deadline mentioned in the updates. Use two short bullet lists with the headings "Wins" and "Upcoming dates". Do not invent dates.
```

`brief` (maxTokens 900):
```
Write the team's morning brief. Lead with blockers that need someone to act today, naming the person who can unblock each. Then list the most important wins. Finish with upcoming dates and anything at risk of missing them. One item per segment, each under 220 characters, plain language.
```

---

## 2. Inbox triage

- slug: `inbox-triage`
- name: `Inbox triage`
- description: `Classify incoming messages by urgency, draft replies for the urgent ones and produce a prioritized list.`

### Nodes

| id | type | label |
|---|---|---|
| `in_messages` | input | Incoming messages |
| `ai_classify` | ai | Classify |
| `ai_drafts` | ai | Draft replies |
| `brief` | brief | Priority list |

### Edges

`in_messages→ai_classify`, `in_messages→ai_drafts`, `ai_classify→ai_drafts`, `ai_classify→brief`, `ai_drafts→brief`

### Input text (`in_messages`)

```
Message 1 — Dana (Acme Corp): Our dashboard has been down since 8am and our CEO is presenting to the board at 11. Please call me as soon as you read this.

Message 2 — Leo (freelancer): Could I get a copy of the March invoice? No rush at all.

Message 3 — Mira (BrightCo): We are interested in the team plan for about 40 seats. Could someone send pricing and a demo slot this week?

Message 4 — Tom (newsletter reader): Just letting you know your last email landed in my spam folder. Thought you would want to know.

Message 5 — Ines (Northwind): The export feature drops rows whose names contain accents. We found 12 affected customers. Not urgent, but it is embarrassing in front of our clients.
```

### Prompts

`ai_classify` (maxTokens 500):
```
For each numbered message, output one bullet in the form: "Message N — urgency (critical, high, normal or low) — category (outage, sales, billing, bug, feedback or other) — one-sentence reason". Base urgency on business impact and time pressure stated in the message.
```

`ai_drafts` (maxTokens 600):
```
Using the classification and the original messages, write a short, professional reply draft for every message rated critical or high, and for any sales enquiry. Label each draft with the message number and sender. Do not promise anything that is not stated in the messages.
```

`brief` (maxTokens 900):
```
Produce a prioritized action list for the person handling this inbox, most urgent first. Each segment is one action: who to respond to, what to do and by when if a time is stated. Mention low-priority messages in one final segment.
```

---

## 3. Meeting to actions

- slug: `meeting-actions`
- name: `Meeting to actions`
- description: `Extract decisions and action items from a meeting transcript and draft the follow-up message.`

### Nodes

| id | type | label |
|---|---|---|
| `in_transcript` | input | Meeting transcript |
| `ai_tasks` | ai | Action items |
| `ai_decisions` | ai | Decisions |
| `ai_followup` | ai | Follow-up message |
| `brief` | brief | Meeting summary |

### Edges

`in_transcript→ai_tasks`, `in_transcript→ai_decisions`, `ai_tasks→ai_followup`, `ai_decisions→ai_followup`, `ai_tasks→brief`, `ai_decisions→brief`, `ai_followup→brief`

### Input text (`in_transcript`)

```
Product sync, Tuesday. Attendees: Jordan (product), Mei (engineering), Carlos (design), Ruth (support).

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
Carlos: Sure, I'll add that to the launch checklist.
```

### Prompts

`ai_tasks` (maxTokens 500):
```
Extract every action item. For each one give: the task, the owner, the due date or deadline exactly as stated (write "not stated" if there is none) and any dependency. One bullet per action item.
```

`ai_decisions` (maxTokens 400):
```
List every decision the group made, and every item explicitly deferred to later. Use two short bullet lists with the headings "Decided" and "Deferred".
```

`ai_followup` (maxTokens 500):
```
Draft a short follow-up message to all attendees summarizing the decisions and listing each action item with its owner and deadline. Keep it under 150 words and do not add information that is not in the material.
```

`brief` (maxTokens 900):
```
Write the meeting summary. First the key decisions, then the action items grouped by owner, then the risks to the launch date. One item per segment, each under 220 characters.
```

---

## 4. Template tests

- Each template validates with zero issues.
- Each template has exactly one `brief` node, at least one `input` node, and no more than 8 nodes.
- Every `brief` node's direct upstream ids match the edges listed above.
- Seed creation is idempotent: running the upsert twice yields three template rows.
