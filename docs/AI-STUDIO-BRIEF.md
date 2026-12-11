# Google AI Studio prompts — Daybreak frontend (9 short phases)

How to use:

1. Open Google AI Studio and start a new app build.
2. Paste **one prompt at a time**, in order (A to I). Wait for it to finish, test the preview, tick the "Check before moving on" list, then paste the next.
3. If a phase misbehaves, paste the **Fix prompt** at the bottom with a description of the problem instead of moving on.
4. Standing rules live in Prompt A only. The conversation carries them forward. If AI Studio seems to forget them, paste the **Reminder** at the bottom.
5. When Phase I is done, export the code into the repository's `src/` folder (see `docs/PLAN.md`, Phase 4).

Visual design, layout, styling and interaction patterns are intentionally unspecified. Let AI Studio choose.

---

## Prompt A — Foundation

````
Build the frontend for "Daybreak", a visual workflow tool. Frontend only: no backend, no AI SDK, no Gemini API and no API keys anywhere in the app.

Product: a team builds a small workflow graph of four node types and runs it to get a brief.
- input: text the visitor provides (no incoming edges).
- ai: an AI step with a prompt (needs at least one incoming edge).
- join: merges upstream outputs, no AI (needs at least one incoming edge).
- brief: the final step; exactly one per graph, no outgoing edges, at least one incoming edge. It produces a list of segments, each citing the direct upstream nodes it came from.
A run executes the graph and stores every node's input and output.

Standing rules for this whole conversation:
- React + TypeScript + Vite. Use @xyflow/react for the graph canvas. Keep other dependencies minimal.
- All code under src/. No AI Studio-specific globals or APIs, so the folder can be copied into another Vite project unchanged.
- All data goes through the ApiClient interface below. Implement MockApiClient now (in-memory data, simulated latency of 200-600 ms). An HttpApiClient comes later. Choose with import.meta.env.VITE_USE_MOCK === 'true'; default to the mock here.
- Path routing: "/" (workflow list), "/w/:workflowId" (workflow view/editor/runner), "/r/:runId" (run detail).
- Render model output only as plain text or sanitized markdown, never as raw HTML.
- Browser storage only for convenience: edit tokens (map workflowId to token) and the list of the visitor's own workflow ids.
- Every interactive control is keyboard operable and labelled. Every async action has loading, empty and error states.
- You choose all visual design. Do not ask me about design.

Task for this step only:
1. Create the structure: src/types.ts, src/api/ApiClient.ts, src/api/MockApiClient.ts, src/api/index.ts (exports a single `api` instance chosen by VITE_USE_MOCK), src/routes/, src/features/.
2. Put these types in src/types.ts:

export type NodeType = 'input' | 'ai' | 'join' | 'brief';
export interface Position { x: number; y: number }
interface BaseNode { id: string; position: Position }
export interface InputNode extends BaseNode { type: 'input'; data: { label: string; text: string } }
export interface AiNode extends BaseNode { type: 'ai'; data: { label: string; prompt: string; maxTokens?: number } }
export interface JoinNode extends BaseNode { type: 'join'; data: { label: string } }
export interface BriefNode extends BaseNode { type: 'brief'; data: { label: string; prompt: string; maxTokens?: number } }
export type GraphNode = InputNode | AiNode | JoinNode | BriefNode;
export interface GraphEdge { id: string; source: string; target: string }
export interface Graph { version: 1; nodes: GraphNode[]; edges: GraphEdge[] }
export type RunStatus = 'queued' | 'running' | 'succeeded' | 'failed';
export type NodeRunStatus = 'pending' | 'running' | 'succeeded' | 'failed' | 'skipped';
export interface WorkflowSummary { id: string; slug: string | null; name: string; description: string; isTemplate: boolean; nodeCount: number; updatedAt: string }
export interface Workflow extends WorkflowSummary { graph: Graph; createdAt: string }
export interface NodeRun { nodeId: string; nodeType: NodeType; label: string; status: NodeRunStatus; upstreamNodeIds: string[]; inputText: string | null; outputText: string | null; model: string | null; inputTokens: number; outputTokens: number; errorCode: string | null; errorMessage: string | null; startedAt: string | null; finishedAt: string | null }
export interface BriefSegment { text: string; sources: string[] }
export interface Brief { segments: BriefSegment[]; provenanceDegraded: boolean }
export interface RunSummary { id: string; workflowId: string; status: RunStatus; isSeed: boolean; createdAt: string; finishedAt: string | null }
export interface RunDetail extends RunSummary { startedAt: string | null; errorCode: string | null; errorMessage: string | null; inputTokens: number; outputTokens: number; graph: Graph; nodeRuns: NodeRun[]; brief: Brief | null }
export interface ValidationIssue { code: string; message: string; nodeId?: string; edgeId?: string }
export interface ApiErrorBody { error: { code: string; message: string; details?: unknown; retryAfterSeconds?: number } }

3. In src/api/ApiClient.ts define:

export class ApiClientError extends Error { status: number; code: string; details?: unknown; retryAfterSeconds?: number }
export interface ApiClient {
  listWorkflows(): Promise<WorkflowSummary[]>;
  getWorkflow(idOrSlug: string): Promise<Workflow>;
  createWorkflow(input: { name: string; description?: string; graph: Graph }): Promise<{ workflow: Workflow; editToken: string }>;
  updateWorkflow(id: string, editToken: string, patch: { name?: string; description?: string; graph?: Graph }): Promise<Workflow>;
  listRuns(workflowId: string, opts?: { limit?: number; seedOnly?: boolean }): Promise<RunSummary[]>;
  createRun(input: { workflowId: string; inputOverrides?: Record<string, string> }): Promise<RunDetail>; // returns status 'queued'
  getRun(id: string): Promise<RunDetail>;
}

4. MockApiClient for now: one tiny workflow (one input, one ai, one brief, connected) so the pages can load something. getWorkflow throws ApiClientError(404, 'NOT_FOUND') for unknown ids.
5. Routes with placeholder pages that load data through `api` and show raw names, with loading and error states.
````

**Check before moving on:** the app runs; `/` shows the tiny workflow's name; `/w/<id>` loads it; an unknown id shows a not-found error; no Gemini or API key code exists.

---

## Prompt B — Mock data and simulated runs

````
Same rules as before. Task for this step only: make MockApiClient rich enough to demonstrate every later feature.

1. Three template workflows (isTemplate true, read-only), with these graphs (ids are final). Node positions are only canvas data: compute them with a simple function that places nodes left to right by dependency level.
- "Standup digest" (slug standup-digest): inputs in_alex, in_priya, in_sam -> join join_updates -> ai ai_blockers and ai ai_wins -> brief "brief". Edges: each input->join_updates; join_updates->ai_blockers; join_updates->ai_wins; ai_blockers->brief; ai_wins->brief.
- "Inbox triage" (slug inbox-triage): input in_messages -> ai ai_classify; in_messages -> ai_drafts; ai_classify -> ai_drafts; ai_classify -> brief; ai_drafts -> brief.
- "Meeting to actions" (slug meeting-actions): input in_transcript -> ai ai_tasks and ai ai_decisions; ai_tasks and ai_decisions -> ai ai_followup; ai_tasks, ai_decisions and ai_followup -> brief.
Give each node a label, short realistic fictional sample text (inputs) or a plausible prompt (ai and brief nodes).

2. One saved demo run per template: isSeed true, status 'succeeded', complete nodeRuns (inputText/outputText filled, token counts, model "demo-model") and a brief with 5-8 segments whose `sources` are ids of the brief node's direct upstream nodes.

3. createRun(workflowId, inputOverrides): returns a 'queued' RunDetail whose graph is a snapshot of the workflow graph with the input node texts replaced by inputOverrides. Subsequent getRun calls advance node statuses level by level (pending -> running -> succeeded) over about 6-10 seconds, then the run succeeds with fake outputs and a brief. Token counts are fake numbers.

4. Failure triggers, based on text inside any input node of the snapshot:
- contains "FAIL": one ai node fails (errorCode UPSTREAM_ERROR) and every descendant becomes 'skipped' (errorCode UPSTREAM_FAILED); the run fails and brief is null.
- contains "LIMIT": createRun throws ApiClientError(429, 'RATE_LIMITED') with retryAfterSeconds 30.
- contains "DISABLED": createRun throws ApiClientError(503, 'RUNS_DISABLED').
- contains "DEGRADE": the run succeeds but brief.provenanceDegraded is true.

5. listRuns returns the workflow's runs newest first, honoring limit and seedOnly. getRun works for seeded and newly created runs.
````

**Check before moving on:** in the preview or console you can list three templates, fetch their runs, create a run and watch it advance, and trigger each failure by editing an input override.

---

## Prompt C — Workflow list and read-only graph view

````
Same rules as before. Task for this step only: the workflow list and a read-only workflow view.

1. "/" shows all workflows (templates and the visitor's own, from stored ids) with name, description and node count. Each opens "/w/:workflowId". Include loading, empty and error states and a notice that workflows, inputs and outputs are stored and viewable by anyone with the link, so visitors should not enter sensitive data.
2. "/w/:workflowId" loads the workflow and draws its graph on a @xyflow/react canvas, read-only for now. Each node shows its type and label. Selecting a node shows its configuration (label, input text or prompt, maxTokens where applicable) in read-only form.
3. Edges are drawn from source to target. Fit the graph into view on load.
4. Put graph helper functions in src/graph.ts: upstreamOf(graph, nodeId), ancestorsOf(graph, nodeId), topoLevels(graph) (array of arrays of node ids by dependency level), provenanceChain(graph, sources) (union of sources and all their ancestors, in topological order).
````

**Check before moving on:** all three templates open and show correct graphs; selecting nodes shows their config; unknown ids show an error state.

---

## Prompt D — Editing and validation

````
Same rules as before. Task for this step only: editing and validation. Do not change the visual design.

1. Editing is allowed only on workflows the visitor owns (they own it when its id is in the stored own-workflows list and an edit token is stored). Templates and others' workflows stay read-only. For this step, add a way to start a new workflow from a minimal valid starter graph (one input, one ai, one brief, connected) which is held in memory until saving is built in a later step; treat it as owned.
2. In editable mode: add nodes of any of the four types, delete nodes (with their edges), connect and disconnect nodes, and edit each node's configuration. Node ids are generated by the app (1-32 chars of [a-zA-Z0-9_-]). Prevent obviously invalid connections at edit time (an edge into an input node, an edge out of the brief node, a self-loop, a duplicate edge).
3. Implement src/validation.ts exporting validateGraph(graph): ValidationIssue[]. Return ALL issues, not only the first. Rules:
- GRAPH_TOO_LARGE: more than 8 nodes or 16 edges.
- DUPLICATE_NODE_ID: two nodes share an id.
- DUPLICATE_EDGE: same source and target twice.
- UNKNOWN_EDGE_ENDPOINT: an edge references a missing node.
- CYCLE_DETECTED: the graph contains a cycle (including a self-loop).
- NO_INPUT_NODE: no input node.
- BRIEF_COUNT_INVALID: not exactly one brief node.
- BRIEF_HAS_OUTGOING: the brief node has an outgoing edge.
- INPUT_HAS_INCOMING: an input node has an incoming edge.
- MISSING_INCOMING: an ai, join or brief node has no incoming edge.
- UNREACHABLE_TO_BRIEF: a node has no path to the brief node.
- FIELD_EMPTY: empty label; empty prompt on ai or brief; empty text on input.
- FIELD_TOO_LONG: label over 40, prompt over 1200, input text over 6000 characters, or total input text across all input nodes over 20000.
- FIELD_OUT_OF_RANGE: maxTokens outside 100-800 for ai, or 300-1200 for brief.
4. Show validation issues live while editing: next to the offending node when the issue has a nodeId, otherwise for the graph as a whole. Include a visible summary count.
````

**Check before moving on:** you can build a valid graph from the starter; each rule can be triggered (e.g. delete the brief node, create a cycle, empty a prompt) and shows a message; templates cannot be edited.

---

## Prompt E — Running and progress

````
Same rules as before. Task for this step only: running a workflow and showing progress. Do not change the visual design.

1. On "/w/:workflowId" add a Run action. It is disabled with an explanation when validateGraph returns issues. Before running, the visitor can override the text of any input node for this run only, without saving (works on read-only templates too).
2. Run calls api.createRun({ workflowId, inputOverrides }) then polls api.getRun every 1500 ms until status is 'succeeded' or 'failed'. Stop polling after 180 seconds and show a timed-out state with a link to "/r/:runId". Stop polling when the visitor leaves the page.
3. While running, each node on the canvas shows its status (pending, running, succeeded, failed, skipped). Once a node finishes, selecting it shows its input text, output text, model and token counts. Failed nodes show errorCode and errorMessage; skipped nodes show why.
4. Show the run's id as a link to "/r/:runId" and a short run summary (status, token totals).
5. Only one run can be in progress per page at a time.
````

**Check before moving on:** run a template with the mock; watch statuses advance; open node details; run with an override; trigger FAIL and see failed and skipped nodes.

---

## Prompt F — Brief, provenance and run detail

````
Same rules as before. Task for this step only: the brief with provenance, and the run detail page. Do not change the visual design.

1. When a run succeeds, show the brief: a list of segments (brief.segments). If brief.provenanceDegraded is true, show a clear indicator that attribution is approximate.
2. Selecting a segment highlights on the canvas the nodes in segment.sources plus all of their ancestors (use provenanceChain with the run's graph snapshot), and lets the visitor read each of those nodes' input and output text from run.nodeRuns, in topological order. Selecting a node on the canvas still shows its details.
3. A failed run with no brief shows which nodes failed or were skipped and why.
4. "/r/:runId" loads the run, renders its stored graph snapshot read-only with the same node statuses, brief and provenance behavior, links back to its workflow (/w/:workflowId), and polls if the run is not yet terminal.
5. Reuse components between the workflow page and the run page.
````

**Check before moving on:** click each segment and see the right lineage; DEGRADE shows the indicator; `/r/:runId` works for seeded and new runs; FAIL shows the failure summary.

---

## Prompt G — Saving, sharing, history

````
Same rules as before. Task for this step only: saving, ownership, sharing and run history. Do not change the visual design.

1. "Save as my workflow": available on templates and on workflows the visitor does not own. It calls api.createWorkflow({ name, description, graph }), stores the returned editToken (workflowId -> token) and adds the id to the stored own-workflows list, then navigates to the new workflow in editable mode.
2. For owned workflows, Save calls api.updateWorkflow(id, editToken, patch). Disable Save when validation issues exist. Show saved/unsaved state. Handle 403 (token wrong or lost) with a clear message and an option to save as a new workflow instead.
3. Replace the in-memory starter workflow from the editing step with real createWorkflow on first save.
4. Show a shareable link for the workflow. Anyone with the link can open and run it but only the holder of the edit token can modify it.
5. Show the workflow's recent runs (api.listRuns with limit 20): status and time, each opening "/r/:runId". Include empty and error states.
6. On "/", list the visitor's own workflows from stored ids; handle ids that no longer load.
7. Update MockApiClient so createWorkflow/updateWorkflow store data in memory, generate ids and edit tokens, enforce the edit token (403 FORBIDDEN on mismatch) and refuse updates to templates.
````

**Check before moving on:** edit a template copy, save it, reload, see it in your list; try updating with a wrong token (clear 403 state); run it and see it in history.

---

## Prompt H — Error, empty and fallback states

````
Same rules as before. Task for this step only: make every error and edge state reachable and correct. Do not change the visual design.

1. RATE_LIMITED (429): tell the visitor when they can retry using retryAfterSeconds, with a visible countdown or time.
2. RUNS_DISABLED (503), rate limiting, or a failed run: offer the saved demo run for that workflow. Fetch it with api.listRuns(workflowId, { seedOnly: true, limit: 1 }) and open it via "/r/:runId". Label it clearly as a saved run (RunSummary.isSeed). If none exists, say so.
3. Not found (workflow or run), network failure, validation failure from the server (ApiClientError.details is a ValidationIssue[]; show those issues), polling timed out, failed save.
4. Empty states: no own workflows, no runs yet, a brief with no segments.
5. Loading must be indicated for every fetch.
6. Make all of these reachable with the mock triggers (FAIL, LIMIT, DISABLED, DEGRADE) and write a short list in the README of how to reach each one.
````

**Check before moving on:** every trigger leads to the right message; the saved demo run fallback opens and is labeled; no unhandled errors in the console.

---

## Prompt I — Finalize for hand-off

````
Same rules as before. Task for this step only: make the code ready to copy into another repository. Do not change the visual design.

1. Implement HttpApiClient (src/api/HttpApiClient.ts) with real fetch calls and the same ApiClient interface:
- listWorkflows: GET /api/workflows -> { workflows }
- getWorkflow: GET /api/workflows/:idOrSlug -> { workflow }
- createWorkflow: POST /api/workflows body { name, description?, graph } -> 201 { workflow, editToken }
- updateWorkflow: PUT /api/workflows/:id with header x-edit-token, body patch -> { workflow }
- listRuns: GET /api/workflows/:id/runs?limit=20&seed=false -> { runs }
- createRun: POST /api/runs body { workflowId, inputOverrides? } -> 201 { run }
- getRun: GET /api/runs/:id -> { run }
Errors come as { error: { code, message, details?, retryAfterSeconds? } }; throw ApiClientError with status, code, message, details and retryAfterSeconds (also read the Retry-After header for 429).
2. Keep MockApiClient and choose between them with import.meta.env.VITE_USE_MOCK === 'true'.
3. Remove any dependency on Gemini, @google/genai or AI Studio-specific APIs, and any API key usage. Confirm the app talks only to the ApiClient interface.
4. Make sure every interactive control is keyboard operable and labelled.
5. Write src/README.md: how to switch between mock and HTTP clients, the mock triggers, the folder structure, and the list of npm dependencies. List which files (types.ts, validation.ts, graph.ts) are meant to be replaced later by shared code.
6. Report anything from the product description that is not implemented.
````

**Check before moving on:** the app still works in mock mode; search the code for `genai`, `gemini`, `API_KEY` and find nothing; `src/README.md` exists. Then export the project and copy it into `src/` of the repository.

---

## Fix prompt (reuse after any phase)

````
Same rules as before. Problem: <describe what you did, what you expected and what happened; paste any error text>. Find the root cause, state it in two sentences, fix it with the smallest change, and do not change the visual design or unrelated features. Then list what you changed.
````

## Reminder (paste only if AI Studio drifts)

````
Reminder of the standing rules: frontend only; all data through the ApiClient interface (mock now, HTTP later); no Gemini or any AI SDK or API keys in the app; React + TypeScript + Vite + @xyflow/react; code under src/ and portable; render model output as text or sanitized markdown only; browser storage only for edit tokens and own workflow ids; keyboard operable labelled controls; loading, empty and error states for async actions; you choose all visual design. Continue with the current task without changing unrelated features.
````
