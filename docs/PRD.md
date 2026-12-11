# PRD — Daybreak

## 1. Summary

Daybreak lets a team assemble a small workflow graph of **inputs → AI steps → one brief**, run it with one action, and read a team brief in which **every line is traceable** to the nodes (and their inputs and outputs) that produced it. Workflows, runs and per-node outputs are stored so the brief can be reopened, audited and re-run.

Inspiration: the node-based graph editor idea from `provos/planaieditor` (build and run AI task graphs visually, track provenance of tasks). Daybreak differs by being hosted, shareable by link, usable without installing anything, and aimed at non-developers.

## 2. Hackathon context

- Event: Netlify Unwrapped, week 2 (Dec 8–14, 2026). Theme: **Work tools**.
- Primitives used for core functionality: **Netlify AI Gateway** (every AI step) and **Netlify Database** (workflows, runs, per-node outputs, provenance).
- Judging: creativity, use of the featured primitive, polish.
- Rules that affect the build:
  - New app, built on or after Dec 1.
  - Live URL must stay available and free to use.
  - No new production deploys after the final submission until Dec 18.
  - Solo or team of up to two; entrant must be 18+ with a Netlify account.
  - Eligibility by country is in the Official Rules and must be confirmed by the human before investing further time.
- "Polish" here means working end to end, handling failure gracefully and being understandable on first use. It does not mean any particular visual style (UI design is intentionally unspecified in this repository).

## 3. Problem

Teams spend the start of each day collecting standup notes, triaging inboxes and re-reading meeting notes. AI can summarize, but a summary nobody can trace is a summary nobody trusts. Existing workflow tools are either code-first or opaque.

## 4. Users

- Team leads and ops people who want a repeatable "morning brief" without writing code.
- Hackathon judges and first-time visitors who must understand the product in under a minute using a template.

## 5. Goals

1. A visitor can open a template, run it, and read a brief with per-line provenance without creating an account.
2. A visitor can modify a workflow (edit text and prompts, add, remove and connect nodes), save it, get a link, and re-run it later.
3. Every run and every node's input and output is persisted and inspectable.
4. The app remains usable when live AI calls fail or credits are exhausted (saved demo runs).

## 6. Non-goals (do not build)

- Accounts, login, teams, permissions beyond the edit token.
- Real-time collaboration.
- Scheduling or recurring runs (stretch only, see §9).
- Loops, branches, conditionals, custom code nodes, custom node types.
- File uploads, integrations with email/Slack/calendars.
- Model selection by the visitor, billing, usage dashboards.
- Exporting to Python or other languages.

## 7. User stories and acceptance criteria

**US-1 Browse and open templates**
- The workflow list shows all templates and the visitor's own workflows.
- Opening any workflow shows its graph and node configuration.
- Acceptance: three templates exist after seeding (see `SPEC-TEMPLATES.md`).

**US-2 Run a workflow**
- One action starts a run. Per-node progress (pending, running, succeeded, failed, skipped) updates until the run reaches a terminal status.
- Acceptance: a seeded template run completes in under 90 seconds on production; each node shows its input and output text when finished.

**US-3 Read the brief with provenance**
- The brief is a list of segments. Selecting a segment reveals which upstream nodes it cites, and from there the full chain of ancestor nodes with each node's input and output.
- If provenance could not be parsed reliably, the run is marked "provenance degraded" and the brief still displays with the degraded flag visible.
- Acceptance: for a succeeded run, every segment has at least one source node id that exists in the graph.

**US-4 Edit a graph**
- The visitor can add nodes of the four types, delete nodes, connect and disconnect nodes, and edit each node's configuration (label, text, prompt, max tokens where applicable).
- Validation errors from `SPEC-GRAPH-ENGINE.md` are shown next to the offending node or on the graph as a whole, and block saving and running.
- Acceptance: invalid graphs can never reach the run endpoint from the UI, and the API rejects them regardless.

**US-5 Save and share**
- Saving a modified template creates a new workflow owned by the visitor (edit token returned and kept in browser storage). Saving an existing own workflow updates it.
- Each workflow has a stable link that anyone can open and run; only the holder of the edit token can modify it.
- Acceptance: reload and reopen the link in a private window; the workflow loads and can be run but not edited.

**US-6 Run history**
- A workflow shows its recent runs. Any run has its own link that shows the full run detail, using the graph snapshot taken at run time.
- Acceptance: editing a workflow after a run does not change what that run shows.

**US-7 Re-run with different inputs**
- Before running, the visitor can override the text of any input node for that run without saving the workflow.
- Acceptance: the run's graph snapshot contains the overridden text.

**US-8 Resilience**
- If a live run fails because of rate limiting, exhausted credits, a disabled-runs switch or an upstream error, the app tells the visitor what happened and offers the most recent saved demo run for that workflow, clearly labeled as a saved run.
- Acceptance: with `DAYBREAK_DISABLE_RUNS=true`, running a template shows the saved demo run option and nothing crashes.

## 8. Functional requirements

- FR-1: Four node types (`input`, `ai`, `join`, `brief`) with the exact semantics in `SPEC-GRAPH-ENGINE.md`.
- FR-2: Graph validation implemented once in `shared/` and used by frontend, API and executor.
- FR-3: Asynchronous execution; the client creates a run then polls until terminal.
- FR-4: Persistence of workflows, runs and node runs per `SPEC-DATA-MODEL.md`.
- FR-5: Anonymous use with abuse limits (per-client and global) per `SPEC-API.md`.
- FR-6: Three seeded templates with seeded demo runs.
- FR-7: Visible notice that inputs and outputs are stored and viewable by anyone who has the link; visitors should not enter sensitive data.
- FR-8: Model output is displayed as text or sanitized markdown, never as raw HTML.
- FR-9: Keyboard operability and labelled controls for all interactive elements (baseline accessibility, not a styling requirement).
- FR-10: Every asynchronous action has loading, empty and error states.

## 9. Stretch (only after every must-have in the PLAN is done and deployed)

1. Export a workflow as a JSON file and import it.
2. A scheduled function that runs a chosen template daily and stores the result as a seed-style run (verify Netlify scheduled function support and cost in the docs first).

## 10. Success criteria

- A first-time visitor reaches a brief with visible provenance in under 60 seconds from landing, using only a template.
- Both primitives are visibly central: AI Gateway executes every AI step, Database holds workflows, runs and node runs.
- No unhandled error states in the end-to-end flow on production.
- Submission completed before the deadline with the fields listed in `TESTING-AND-SUBMISSION.md`.
