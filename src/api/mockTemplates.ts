import type { Brief, GraphEdge, NodeRun, RunDetail, Workflow } from '../types';
import { layoutGraphByLevel, type NodeDraft } from './mockGraphUtils';

function makeEdges(pairs: ReadonlyArray<readonly [string, string]>): GraphEdge[] {
  return pairs.map(([source, target]) => ({
    id: `e_${source}__${target}`,
    source,
    target,
  }));
}

function buildTemplate(input: {
  id: string;
  slug: string;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  nodes: NodeDraft[];
  edges: ReadonlyArray<readonly [string, string]>;
}): Workflow {
  const graph = layoutGraphByLevel(input.nodes, makeEdges(input.edges));
  return {
    id: input.id,
    slug: input.slug,
    name: input.name,
    description: input.description,
    isTemplate: true,
    nodeCount: graph.nodes.length,
    createdAt: input.createdAt,
    updatedAt: input.updatedAt,
    graph,
  };
}

function buildSeedRun(input: {
  id: string;
  workflow: Workflow;
  createdAt: string;
  startedAt: string;
  finishedAt: string;
  nodeRuns: NodeRun[];
  brief: Brief;
}): RunDetail {
  const inputTokens = input.nodeRuns.reduce((sum, item) => sum + item.inputTokens, 0);
  const outputTokens = input.nodeRuns.reduce((sum, item) => sum + item.outputTokens, 0);

  return {
    id: input.id,
    workflowId: input.workflow.id,
    status: 'succeeded',
    isSeed: true,
    createdAt: input.createdAt,
    startedAt: input.startedAt,
    finishedAt: input.finishedAt,
    errorCode: null,
    errorMessage: null,
    inputTokens,
    outputTokens,
    graph: structuredClone(input.workflow.graph),
    nodeRuns: input.nodeRuns,
    brief: input.brief,
  };
}

const STANDUP_WORKFLOW = buildTemplate({
  id: 'tpl-standup-digest',
  slug: 'standup-digest',
  name: 'Standup digest',
  description: 'Combines individual morning check-ins into separate win and blocker passes, then writes a team brief.',
  createdAt: '2026-12-01T08:00:00.000Z',
  updatedAt: '2026-12-10T09:15:00.000Z',
  nodes: [
    {
      id: 'in_alex',
      type: 'input',
      data: {
        label: 'Alex update',
        text: 'Shipped connection pooling to production checkout; p95 latency dropped from 410ms to 290ms. Today I am wiring retry metrics for webhook deliveries. Blocked on staging database credentials from Ops so I cannot run the failover drill yet.',
      },
    },
    {
      id: 'in_priya',
      type: 'input',
      data: {
        label: 'Priya update',
        text: 'Closed the invoice rounding bug reported by Northwind. Started drafting the CSV importer validation banners with Leo. Waiting on legal sign-off for the updated export retention note before Friday release.',
      },
    },
    {
      id: 'in_sam',
      type: 'input',
      data: {
        label: 'Sam update',
        text: 'Finished browser accessibility sweep on the settings drawer and fixed three keyboard focus traps. Helping support investigate slow PDF exports on accounts with more than 500 line items; need a read-replica snapshot to reproduce.',
      },
    },
    {
      id: 'join_updates',
      type: 'join',
      data: {
        label: 'All check-ins',
      },
    },
    {
      id: 'ai_blockers',
      type: 'ai',
      data: {
        label: 'Identify blockers',
        prompt: 'Extract every blocker, dependency, or open risk across the team check-ins. Name the owner and what is needed to unblock each item.',
        maxTokens: 320,
      },
    },
    {
      id: 'ai_wins',
      type: 'ai',
      data: {
        label: 'Summarize wins',
        prompt: 'List completed work, measurable improvements, and active forward progress from the combined check-ins.',
        maxTokens: 320,
      },
    },
    {
      id: 'brief',
      type: 'brief',
      data: {
        label: 'Morning brief',
        prompt: 'Combine wins and blockers into a crisp daily digest of 5 to 8 self-contained statements for engineering leads.',
        maxTokens: 400,
      },
    },
  ],
  edges: [
    ['in_alex', 'join_updates'],
    ['in_priya', 'join_updates'],
    ['in_sam', 'join_updates'],
    ['join_updates', 'ai_blockers'],
    ['join_updates', 'ai_wins'],
    ['ai_blockers', 'brief'],
    ['ai_wins', 'brief'],
  ],
});

const STANDUP_JOINED = [
  '## Alex update',
  'Shipped connection pooling to production checkout; p95 latency dropped from 410ms to 290ms. Today I am wiring retry metrics for webhook deliveries. Blocked on staging database credentials from Ops so I cannot run the failover drill yet.',
  '',
  '## Priya update',
  'Closed the invoice rounding bug reported by Northwind. Started drafting the CSV importer validation banners with Leo. Waiting on legal sign-off for the updated export retention note before Friday release.',
  '',
  '## Sam update',
  'Finished browser accessibility sweep on the settings drawer and fixed three keyboard focus traps. Helping support investigate slow PDF exports on accounts with more than 500 line items; need a read-replica snapshot to reproduce.',
].join('\n');

const STANDUP_BLOCKERS = [
  '- Staging failover drill (Alex): blocked waiting on staging database credentials from Ops.',
  '- Export retention copy (Priya): needs legal sign-off before Friday release.',
  '- Slow PDF exports above 500 line items (Sam): blocked reproducing without a read-replica snapshot.',
].join('\n');

const STANDUP_WINS = [
  '- Production checkout connection pooling shipped, cutting p95 latency from 410ms to 290ms (Alex).',
  '- Northwind invoice rounding bug resolved; CSV importer validation banners drafted with Leo (Priya).',
  '- Settings drawer accessibility sweep completed with three keyboard focus traps fixed (Sam).',
  '- Webhook retry telemetry is actively underway today (Alex).',
].join('\n');

const STANDUP_SEED_RUN = buildSeedRun({
  id: 'run-seed-standup',
  workflow: STANDUP_WORKFLOW,
  createdAt: '2026-12-10T09:16:00.000Z',
  startedAt: '2026-12-10T09:16:00.500Z',
  finishedAt: '2026-12-10T09:16:07.800Z',
  nodeRuns: [
    {
      nodeId: 'in_alex',
      nodeType: 'input',
      label: 'Alex update',
      status: 'succeeded',
      upstreamNodeIds: [],
      inputText: null,
      outputText:
        'Shipped connection pooling to production checkout; p95 latency dropped from 410ms to 290ms. Today I am wiring retry metrics for webhook deliveries. Blocked on staging database credentials from Ops so I cannot run the failover drill yet.',
      model: null,
      inputTokens: 0,
      outputTokens: 0,
      errorCode: null,
      errorMessage: null,
      startedAt: '2026-12-10T09:16:00.500Z',
      finishedAt: '2026-12-10T09:16:01.200Z',
    },
    {
      nodeId: 'in_priya',
      nodeType: 'input',
      label: 'Priya update',
      status: 'succeeded',
      upstreamNodeIds: [],
      inputText: null,
      outputText:
        'Closed the invoice rounding bug reported by Northwind. Started drafting the CSV importer validation banners with Leo. Waiting on legal sign-off for the updated export retention note before Friday release.',
      model: null,
      inputTokens: 0,
      outputTokens: 0,
      errorCode: null,
      errorMessage: null,
      startedAt: '2026-12-10T09:16:00.500Z',
      finishedAt: '2026-12-10T09:16:01.200Z',
    },
    {
      nodeId: 'in_sam',
      nodeType: 'input',
      label: 'Sam update',
      status: 'succeeded',
      upstreamNodeIds: [],
      inputText: null,
      outputText:
        'Finished browser accessibility sweep on the settings drawer and fixed three keyboard focus traps. Helping support investigate slow PDF exports on accounts with more than 500 line items; need a read-replica snapshot to reproduce.',
      model: null,
      inputTokens: 0,
      outputTokens: 0,
      errorCode: null,
      errorMessage: null,
      startedAt: '2026-12-10T09:16:00.500Z',
      finishedAt: '2026-12-10T09:16:01.200Z',
    },
    {
      nodeId: 'join_updates',
      nodeType: 'join',
      label: 'All check-ins',
      status: 'succeeded',
      upstreamNodeIds: ['in_alex', 'in_priya', 'in_sam'],
      inputText: STANDUP_JOINED,
      outputText: STANDUP_JOINED,
      model: null,
      inputTokens: 0,
      outputTokens: 0,
      errorCode: null,
      errorMessage: null,
      startedAt: '2026-12-10T09:16:01.200Z',
      finishedAt: '2026-12-10T09:16:02.400Z',
    },
    {
      nodeId: 'ai_blockers',
      nodeType: 'ai',
      label: 'Identify blockers',
      status: 'succeeded',
      upstreamNodeIds: ['join_updates'],
      inputText: STANDUP_JOINED,
      outputText: STANDUP_BLOCKERS,
      model: 'demo-model',
      inputTokens: 198,
      outputTokens: 74,
      errorCode: null,
      errorMessage: null,
      startedAt: '2026-12-10T09:16:02.400Z',
      finishedAt: '2026-12-10T09:16:05.100Z',
    },
    {
      nodeId: 'ai_wins',
      nodeType: 'ai',
      label: 'Summarize wins',
      status: 'succeeded',
      upstreamNodeIds: ['join_updates'],
      inputText: STANDUP_JOINED,
      outputText: STANDUP_WINS,
      model: 'demo-model',
      inputTokens: 192,
      outputTokens: 82,
      errorCode: null,
      errorMessage: null,
      startedAt: '2026-12-10T09:16:02.400Z',
      finishedAt: '2026-12-10T09:16:05.100Z',
    },
    {
      nodeId: 'brief',
      nodeType: 'brief',
      label: 'Morning brief',
      status: 'succeeded',
      upstreamNodeIds: ['ai_blockers', 'ai_wins'],
      inputText: `## Identify blockers\n${STANDUP_BLOCKERS}\n\n## Summarize wins\n${STANDUP_WINS}`,
      outputText:
        'Checkout p95 latency dropped from 410ms to 290ms after connection pooling shipped. The Northwind invoice rounding bug is closed, and three focus traps were fixed in the settings drawer. Today focuses on webhook retry telemetry and CSV importer validation copy. Three external dependencies need attention: Ops staging credentials for Alex, legal sign-off on retention text for Priya ahead of Friday, and a read-replica snapshot for Sam to reproduce large PDF export delays.',
      model: 'demo-model',
      inputTokens: 214,
      outputTokens: 118,
      errorCode: null,
      errorMessage: null,
      startedAt: '2026-12-10T09:16:05.100Z',
      finishedAt: '2026-12-10T09:16:07.800Z',
    },
  ],
  brief: {
    provenanceDegraded: false,
    segments: [
      {
        text: 'Checkout p95 latency dropped from 410ms to 290ms after Alex shipped connection pooling to production.',
        sources: ['ai_wins'],
      },
      {
        text: 'Priya closed the invoice rounding bug reported by Northwind and began drafting CSV importer validation banners with Leo.',
        sources: ['ai_wins'],
      },
      {
        text: 'Sam completed the settings drawer accessibility sweep, resolving three keyboard focus traps.',
        sources: ['ai_wins'],
      },
      {
        text: 'Alex cannot run the staging failover drill until Ops supplies staging database credentials.',
        sources: ['ai_blockers'],
      },
      {
        text: 'Friday release copy for the updated export retention note is awaiting legal sign-off.',
        sources: ['ai_blockers'],
      },
      {
        text: 'Support’s report of slow PDF exports over 500 lines needs a read-replica snapshot so Sam can reproduce it.',
        sources: ['ai_blockers'],
      },
      {
        text: 'Core product delivery stayed on track across checkout, billing, and accessibility, leaving external ops and legal handoffs as today’s primary risks.',
        sources: ['ai_wins', 'ai_blockers'],
      },
    ],
  },
});

const INBOX_MESSAGES = [
  '1. From: hana@kestrelbio.com | Subject: Duplicate charge on Nov invoice\nWe were billed twice for workspace ID kb-442 on November 28. Can you reverse the second charge and send an updated receipt for our close tomorrow?',
  '2. From: marcus@fieldnote.co | Subject: SAML SSO setup timeline\nOur security team approved upgrading to Annual Team once SAML SSO is active. Do you support Okta SCIM provisioning yet?',
  '3. From: ops-alerts@harborpay.test | Subject: Webhook endpoint returning 502\nThree consecutive retries to /hooks/billing failed between 07:10 and 07:15 UTC.',
  '4. From: elena@redwoodpress.org | Subject: Love the keyboard shortcuts\nQuick note that the new command menu saves our editors a ton of time every morning.',
].join('\n\n');

const INBOX_WORKFLOW = buildTemplate({
  id: 'tpl-inbox-triage',
  slug: 'inbox-triage',
  name: 'Inbox triage',
  description: 'Categorizes incoming customer messages, drafts direct replies using both the messages and triage tags, and compiles a queue brief.',
  createdAt: '2026-12-03T11:00:00.000Z',
  updatedAt: '2026-12-10T14:20:00.000Z',
  nodes: [
    {
      id: 'in_messages',
      type: 'input',
      data: {
        label: 'Incoming messages',
        text: INBOX_MESSAGES,
      },
    },
    {
      id: 'ai_classify',
      type: 'ai',
      data: {
        label: 'Classify urgency',
        prompt: 'Tag each message with category (billing, incident, sales, feedback), urgency (urgent, high, normal, low), and recommended owner.',
        maxTokens: 320,
      },
    },
    {
      id: 'ai_drafts',
      type: 'ai',
      data: {
        label: 'Draft replies',
        prompt: 'Write concise, ready-to-send replies for every customer message requiring a response, ordered by urgency from the triage step.',
        maxTokens: 500,
      },
    },
    {
      id: 'brief',
      type: 'brief',
      data: {
        label: 'Triage brief',
        prompt: 'Produce an operator brief summarizing queue priorities, owner routing, and which replies are ready for review.',
        maxTokens: 400,
      },
    },
  ],
  edges: [
    ['in_messages', 'ai_classify'],
    ['in_messages', 'ai_drafts'],
    ['ai_classify', 'ai_drafts'],
    ['ai_classify', 'brief'],
    ['ai_drafts', 'brief'],
  ],
});

const INBOX_CLASSIFIED = [
  '1. harborpay.test (502 webhook alert) — incident | urgent | Owner: On-call engineering',
  '2. hana@kestrelbio.com (duplicate charge kb-442) — billing | high | Owner: Billing support',
  '3. marcus@fieldnote.co (SAML SSO / Okta SCIM) — sales | normal | Owner: Solutions team',
  '4. elena@redwoodpress.org (command menu praise) — feedback | low | Owner: Product (optional thank-you)',
].join('\n');

const INBOX_DRAFTS = [
  'Draft to Hana (Kestrel Bio): "Hi Hana, thanks for flagging the duplicate November 28 charge on workspace kb-442. I have escalated the second transaction for reversal and will follow up with an updated receipt ahead of your close tomorrow."',
  'Draft to Marcus (Fieldnote): "Hi Marcus, glad to hear your security review is cleared. SAML SSO with Okta is available on Annual Team; I am confirming current SCIM provisioning availability with our team and will send setup docs today."',
  'Draft to Elena (Redwood Press): "Hi Elena, appreciate you writing in—I will pass your note along to the team that shipped the command menu."',
].join('\n\n');

const INBOX_SEED_RUN = buildSeedRun({
  id: 'run-seed-inbox',
  workflow: INBOX_WORKFLOW,
  createdAt: '2026-12-10T14:21:00.000Z',
  startedAt: '2026-12-10T14:21:00.500Z',
  finishedAt: '2026-12-10T14:21:08.100Z',
  nodeRuns: [
    {
      nodeId: 'in_messages',
      nodeType: 'input',
      label: 'Incoming messages',
      status: 'succeeded',
      upstreamNodeIds: [],
      inputText: null,
      outputText: INBOX_MESSAGES,
      model: null,
      inputTokens: 0,
      outputTokens: 0,
      errorCode: null,
      errorMessage: null,
      startedAt: '2026-12-10T14:21:00.500Z',
      finishedAt: '2026-12-10T14:21:01.300Z',
    },
    {
      nodeId: 'ai_classify',
      nodeType: 'ai',
      label: 'Classify urgency',
      status: 'succeeded',
      upstreamNodeIds: ['in_messages'],
      inputText: INBOX_MESSAGES,
      outputText: INBOX_CLASSIFIED,
      model: 'demo-model',
      inputTokens: 226,
      outputTokens: 91,
      errorCode: null,
      errorMessage: null,
      startedAt: '2026-12-10T14:21:01.300Z',
      finishedAt: '2026-12-10T14:21:03.600Z',
    },
    {
      nodeId: 'ai_drafts',
      nodeType: 'ai',
      label: 'Draft replies',
      status: 'succeeded',
      upstreamNodeIds: ['in_messages', 'ai_classify'],
      inputText: `## Incoming messages\n${INBOX_MESSAGES}\n\n## Classify urgency\n${INBOX_CLASSIFIED}`,
      outputText: INBOX_DRAFTS,
      model: 'demo-model',
      inputTokens: 342,
      outputTokens: 138,
      errorCode: null,
      errorMessage: null,
      startedAt: '2026-12-10T14:21:03.600Z',
      finishedAt: '2026-12-10T14:21:05.900Z',
    },
    {
      nodeId: 'brief',
      nodeType: 'brief',
      label: 'Triage brief',
      status: 'succeeded',
      upstreamNodeIds: ['ai_classify', 'ai_drafts'],
      inputText: `## Classify urgency\n${INBOX_CLASSIFIED}\n\n## Draft replies\n${INBOX_DRAFTS}`,
      outputText:
        'Four items arrived in the queue: one urgent webhook alert, one high-priority duplicate charge, one Annual Team SSO inquiry, and one positive feedback note. On-call engineering should verify the 502 responses on /hooks/billing immediately. Replies are drafted for Kestrel Bio, Fieldnote, and Redwood Press pending human send.',
      model: 'demo-model',
      inputTokens: 268,
      outputTokens: 124,
      errorCode: null,
      errorMessage: null,
      startedAt: '2026-12-10T14:21:05.900Z',
      finishedAt: '2026-12-10T14:21:08.100Z',
    },
  ],
  brief: {
    provenanceDegraded: false,
    segments: [
      {
        text: 'Four messages were triaged: one urgent incident, one high-priority billing issue, one sales question, and one low-priority feedback note.',
        sources: ['ai_classify'],
      },
      {
        text: 'HarborPay webhook 502 retries on /hooks/billing (07:10–07:15 UTC) require immediate routing to on-call engineering with no external customer reply drafted.',
        sources: ['ai_classify'],
      },
      {
        text: 'Kestrel Bio’s duplicate November 28 charge on workspace kb-442 is marked high priority for billing support ahead of their close tomorrow.',
        sources: ['ai_classify', 'ai_drafts'],
      },
      {
        text: 'A holding reply to Hana confirms the duplicate charge is escalated for reversal and promises an updated receipt.',
        sources: ['ai_drafts'],
      },
      {
        text: 'Fieldnote’s Annual Team upgrade depends on SAML SSO; the draft reply confirms Okta SAML support while double-checking SCIM provisioning before sending.',
        sources: ['ai_classify', 'ai_drafts'],
      },
      {
        text: 'Redwood Press sent positive feedback on the command menu, and a brief thank-you note is ready for optional follow-up.',
        sources: ['ai_classify', 'ai_drafts'],
      },
    ],
  },
});

const MEETING_TRANSCRIPT = [
  'Nora: Let us lock scope for the Q1 client portal refresh. Are we keeping custom themes in January?',
  'Devon: No, theming adds two weeks of QA. Better to ship the new navigation and activity feed on January 19, then revisit themes in February.',
  'Nora: Agreed—custom themes move to February. Mei, can you publish the finalized activity feed copy by Wednesday?',
  'Mei: Yes, I will share the copy doc Wednesday at noon. Also, should archived projects show up in the default feed filter?',
  'Devon: Default to active projects only, with a toggle for archived. I will open the migration ticket and run the index check tomorrow.',
  'Nora: Great. I will book a 20-minute pilot review with two customer admins for January 22 and circulate this recap to the broader product channel.',
].join('\n');

const MEETING_WORKFLOW = buildTemplate({
  id: 'tpl-meeting-actions',
  slug: 'meeting-actions',
  name: 'Meeting to actions',
  description: 'Extracts tasks and decisions from a transcript in parallel, drafts a follow-up note, and assembles an executive brief.',
  createdAt: '2026-12-05T16:30:00.000Z',
  updatedAt: '2026-12-10T17:05:00.000Z',
  nodes: [
    {
      id: 'in_transcript',
      type: 'input',
      data: {
        label: 'Meeting transcript',
        text: MEETING_TRANSCRIPT,
      },
    },
    {
      id: 'ai_tasks',
      type: 'ai',
      data: {
        label: 'Extract tasks',
        prompt: 'List every concrete action item with owner and due date mentioned in the transcript.',
        maxTokens: 300,
      },
    },
    {
      id: 'ai_decisions',
      type: 'ai',
      data: {
        label: 'Log decisions',
        prompt: 'Capture every finalized scope or product decision, including any rationale shared.',
        maxTokens: 300,
      },
    },
    {
      id: 'ai_followup',
      type: 'ai',
      data: {
        label: 'Draft follow-up',
        prompt: 'Write a short channel recap combining the agreed decisions and assigned action items with owners.',
        maxTokens: 360,
      },
    },
    {
      id: 'brief',
      type: 'brief',
      data: {
        label: 'Meeting brief',
        prompt: 'Synthesize decisions, tasks, and the ready-to-share follow-up plan into 5 to 8 concise brief segments.',
        maxTokens: 420,
      },
    },
  ],
  edges: [
    ['in_transcript', 'ai_tasks'],
    ['in_transcript', 'ai_decisions'],
    ['ai_tasks', 'ai_followup'],
    ['ai_decisions', 'ai_followup'],
    ['ai_tasks', 'brief'],
    ['ai_decisions', 'brief'],
    ['ai_followup', 'brief'],
  ],
});

const MEETING_TASKS = [
  '- Devon: Open the migration ticket and run the database index check tomorrow.',
  '- Mei: Publish the finalized activity feed copy document by Wednesday at noon.',
  '- Nora: Book a 20-minute pilot review with two customer admins for January 22.',
  '- Nora: Share the meeting recap in the broader product channel.',
].join('\n');

const MEETING_DECISIONS = [
  '- Defer custom portal themes to February to avoid adding two weeks of QA.',
  '- Target January 19 to ship the refreshed navigation and activity feed.',
  '- Default the activity feed filter to active projects only, with an explicit toggle to view archived projects.',
].join('\n');

const MEETING_FOLLOWUP =
  'Q1 portal refresh recap: We locked January 19 for the new navigation and activity feed, deferred custom themes to February to keep QA lean, and defaulted the feed to active projects (with an archived toggle). Next steps: Devon runs the index check and opens the migration ticket tomorrow, Mei shares final feed copy Wednesday at noon, and Nora schedules the January 22 pilot review with two customer admins.';

const MEETING_SEED_RUN = buildSeedRun({
  id: 'run-seed-meeting',
  workflow: MEETING_WORKFLOW,
  createdAt: '2026-12-10T17:06:00.000Z',
  startedAt: '2026-12-10T17:06:00.500Z',
  finishedAt: '2026-12-10T17:06:08.400Z',
  nodeRuns: [
    {
      nodeId: 'in_transcript',
      nodeType: 'input',
      label: 'Meeting transcript',
      status: 'succeeded',
      upstreamNodeIds: [],
      inputText: null,
      outputText: MEETING_TRANSCRIPT,
      model: null,
      inputTokens: 0,
      outputTokens: 0,
      errorCode: null,
      errorMessage: null,
      startedAt: '2026-12-10T17:06:00.500Z',
      finishedAt: '2026-12-10T17:06:01.200Z',
    },
    {
      nodeId: 'ai_tasks',
      nodeType: 'ai',
      label: 'Extract tasks',
      status: 'succeeded',
      upstreamNodeIds: ['in_transcript'],
      inputText: MEETING_TRANSCRIPT,
      outputText: MEETING_TASKS,
      model: 'demo-model',
      inputTokens: 215,
      outputTokens: 76,
      errorCode: null,
      errorMessage: null,
      startedAt: '2026-12-10T17:06:01.200Z',
      finishedAt: '2026-12-10T17:06:03.500Z',
    },
    {
      nodeId: 'ai_decisions',
      nodeType: 'ai',
      label: 'Log decisions',
      status: 'succeeded',
      upstreamNodeIds: ['in_transcript'],
      inputText: MEETING_TRANSCRIPT,
      outputText: MEETING_DECISIONS,
      model: 'demo-model',
      inputTokens: 209,
      outputTokens: 69,
      errorCode: null,
      errorMessage: null,
      startedAt: '2026-12-10T17:06:01.200Z',
      finishedAt: '2026-12-10T17:06:03.500Z',
    },
    {
      nodeId: 'ai_followup',
      nodeType: 'ai',
      label: 'Draft follow-up',
      status: 'succeeded',
      upstreamNodeIds: ['ai_tasks', 'ai_decisions'],
      inputText: `## Extract tasks\n${MEETING_TASKS}\n\n## Log decisions\n${MEETING_DECISIONS}`,
      outputText: MEETING_FOLLOWUP,
      model: 'demo-model',
      inputTokens: 184,
      outputTokens: 96,
      errorCode: null,
      errorMessage: null,
      startedAt: '2026-12-10T17:06:03.500Z',
      finishedAt: '2026-12-10T17:06:06.000Z',
    },
    {
      nodeId: 'brief',
      nodeType: 'brief',
      label: 'Meeting brief',
      status: 'succeeded',
      upstreamNodeIds: ['ai_tasks', 'ai_decisions', 'ai_followup'],
      inputText: `## Extract tasks\n${MEETING_TASKS}\n\n## Log decisions\n${MEETING_DECISIONS}\n\n## Draft follow-up\n${MEETING_FOLLOWUP}`,
      outputText:
        'The Q1 portal refresh ships January 19 with updated navigation and an activity feed defaulting to active projects. Custom themes are deferred to February to avoid two weeks of extra QA. Devon owns the migration ticket and index check tomorrow, Mei owns final feed copy Wednesday at noon, and Nora is booking the January 22 pilot review and posting the drafted recap to the product channel.',
      model: 'demo-model',
      inputTokens: 289,
      outputTokens: 132,
      errorCode: null,
      errorMessage: null,
      startedAt: '2026-12-10T17:06:06.000Z',
      finishedAt: '2026-12-10T17:06:08.400Z',
    },
  ],
  brief: {
    provenanceDegraded: false,
    segments: [
      {
        text: 'The refreshed client portal navigation and activity feed are locked for a January 19 release.',
        sources: ['ai_decisions'],
      },
      {
        text: 'Custom themes were deferred to February so QA stays within the two-week savings needed for January delivery.',
        sources: ['ai_decisions'],
      },
      {
        text: 'The activity feed will show active projects by default and provide a toggle to inspect archived projects.',
        sources: ['ai_decisions'],
      },
      {
        text: 'Devon will open the migration ticket and complete the index check tomorrow.',
        sources: ['ai_tasks'],
      },
      {
        text: 'Mei will publish the finalized activity feed copy document by Wednesday at noon.',
        sources: ['ai_tasks'],
      },
      {
        text: 'Nora will schedule a 20-minute pilot review with two customer admins for January 22, three days after the target launch.',
        sources: ['ai_tasks', 'ai_decisions'],
      },
      {
        text: 'A single-paragraph recap is drafted and ready for Nora to post to the broader product channel.',
        sources: ['ai_tasks', 'ai_followup'],
      },
    ],
  },
});

export const TEMPLATE_WORKFLOWS: Workflow[] = [
  STANDUP_WORKFLOW,
  INBOX_WORKFLOW,
  MEETING_WORKFLOW,
];

export const SEED_RUNS: RunDetail[] = [
  STANDUP_SEED_RUN,
  INBOX_SEED_RUN,
  MEETING_SEED_RUN,
];
