# OpenCode prompts

How to use:

1. Put this whole folder in a new Git repository: `AGENTS.md` at the root, everything else under `docs/`. OpenCode reads `AGENTS.md` automatically.
2. Paste one prompt at a time, in order. Each prompt is scoped to one phase of `docs/PLAN.md`.
3. Start each phase in plan mode if your OpenCode setup has one, read the proposed approach, then switch to build mode.
4. After each prompt, check the exit criteria of the phase in `docs/PLAN.md` before moving on.
5. If the agent stops and asks for something, it is probably a human step (`PLAN.md` "Human steps").

Prompts are deliberately small and explicit. Do not merge them.

---

## Prompt 0 — Netlify notes (no code)

```
Read AGENTS.md and docs/SPEC-ARCHITECTURE.md.

Task: create docs/NETLIFY-NOTES.md. Do not write any application code in this task.

Fetch the current Netlify documentation (append .md to a docs.netlify.com URL to get markdown; index at https://docs.netlify.com/llms.txt) and record, with the URL of the source for each item and short code snippets copied from the docs:
1. Netlify Database: how to enable it, how to get a client and run parameterized queries from a Netlify Function, where migration files go and how they are named, how migrations are applied locally and in production, and any limits or billing behavior that matter (for example sleeping when idle).
2. Netlify Functions v2: handler signature, how to declare a path with parameters (for example /api/runs/:id), how to read path params, request headers and the client IP (context.ip), and the synchronous timeout.
3. Background functions: naming, how they are invoked, route, response behavior, maximum duration, and whether AI Gateway environment variables are available inside them.
4. AI Gateway: how the Anthropic SDK picks up the environment variables, what has to happen before it works (production deploy), supported model ids, and the rate limits on the free plan.
5. Local development: the exact CLI commands to run Functions, Database and AI Gateway locally, and how to link the project.
6. Rate limiting rules for sites: whether and how to configure them for /api paths.
7. netlify.toml settings needed for a Vite SPA (build command, publish directory, SPA redirect).

End the file with a section "Differences from the specs" listing anything that contradicts docs/SPEC-*.md. Do not edit the specs. Stop after writing the file and summarize in 10 lines.
```

---

## Prompt 1 — Scaffold and stub deploy (Phase 0)

```
Read AGENTS.md, docs/SPEC-ARCHITECTURE.md, docs/NETLIFY-NOTES.md and Phase 0 of docs/PLAN.md.

Do tasks 0.2, 0.3 and 0.4 only:
- Scaffold Vite + React + TypeScript (strict), vitest, folders shared/ and netlify/functions/ as in SPEC-ARCHITECTURE.md section 2.
- Add bun scripts: dev (Netlify CLI), build, typecheck, test.
- netlify.toml with the build settings and the SPA redirect from docs/NETLIFY-NOTES.md.
- A placeholder page that only says the app name.
- netlify/functions/health.ts implementing GET /api/health per docs/SPEC-API.md section 5.
- .env.example with the variable names from SPEC-ARCHITECTURE.md section 5 (no values) and a .gitignore.
- The initial database migration from docs/SPEC-DATA-MODEL.md section 1, placed and named as docs/NETLIFY-NOTES.md says.

Do not add anything else. Run bun run typecheck and bun test. Tick the PLAN checkboxes you completed and commit with "phase-0: scaffold". Then list the human steps I must do next (PLAN H2-H4) as a numbered list.
```

---

## Prompt 1B — AI Gateway smoke test (Phase 0, after the first production deploy)

```
Read AGENTS.md and docs/NETLIFY-NOTES.md.

Add a temporary Netlify Function GET /api/_smoke-model that makes one call through AI Gateway using the Anthropic SDK exactly as in docs/SPEC-GRAPH-ENGINE.md section 5.3 (max_tokens 50, user message "Reply with the single word: ok") and returns { ok: true, text, inputTokens, outputTokens } or { ok: false, errorCode }. Do not log the response text. Commit with "phase-0: temporary smoke function". I will deploy, test it and then ask you to delete it.
```

After you confirm it works in production, send:

```
Delete the temporary smoke function and any references to it. Run typecheck and tests. Commit with "phase-0: remove smoke function". Tick PLAN task 0.6.
```

---

## Prompt 2 — Shared engine (Phase 1)

```
Read AGENTS.md, docs/SPEC-GRAPH-ENGINE.md in full, docs/SPEC-TEMPLATES.md and Phase 1 of docs/PLAN.md.

Implement tasks 1.1 to 1.8 in shared/ exactly as specified, one task at a time, running typecheck and tests after each, committing after each ("phase-1: ..."). Rules:
- Pure TypeScript only. No network, no Node-only or DOM imports.
- executeRun receives its model client, its store (persistence callbacks) and a clock as parameters.
- Write every test listed in SPEC-GRAPH-ENGINE.md section 8 and the template tests in SPEC-TEMPLATES.md section 4.
- Copy the template prompts and input texts verbatim.

When finished, report: files created, number of tests, and any place where the spec was ambiguous (append those to docs/DECISIONS.md).
```

---

## Prompt 3 — Database layer and API (Phase 2)

```
Read AGENTS.md, docs/SPEC-API.md, docs/SPEC-DATA-MODEL.md, docs/NETLIFY-NOTES.md and Phase 2 of docs/PLAN.md.

Implement tasks 2.1 to 2.5. Rules:
- Use the Netlify Database client syntax from docs/NETLIFY-NOTES.md. Parameterized SQL only.
- One error envelope as in SPEC-API.md section 1. Validate bodies, queries and params with zod and shared/ validation.
- Hash edit tokens with SHA-256 and compare in constant time. Hash client IPs with CLIENT_HASH_SALT; never store raw IPs.
- Enforce the limits in SPEC-API.md (per-client and global). POST /api/runs only creates the run and node runs in this phase and returns the queued run; leave a clearly marked function trigger stub for Phase 3.
- Do not add endpoints that are not in the spec.

Verify locally with the Netlify CLI and curl: create a workflow, update it with and without the token, create a run, read it back. Paste the curl commands you used into docs/DECISIONS.md under "Phase 2 verification". Tick PLAN checkboxes and commit per task.
```

---

## Prompt 4 — Executor and AI Gateway (Phase 3)

```
Read AGENTS.md, docs/SPEC-GRAPH-ENGINE.md sections 5 and 7, docs/SPEC-ARCHITECTURE.md section 4, docs/NETLIFY-NOTES.md and Phase 3 of docs/PLAN.md.

Implement tasks 3.1 to 3.5:
- netlify/functions/lib/model.ts: ModelClient using @anthropic-ai/sdk with no constructor arguments, model from DAYBREAK_MODEL (default claude-haiku-5-5), error mapping exactly as in SPEC-GRAPH-ENGINE.md section 5.3. No temperature, no keys, no base URL.
- netlify/functions/execute-run-background.ts: requires x-internal-token, claims the run atomically, calls executeRun with the real model client and a database-backed store that persists after every node transition.
- Trigger the executor from POST /api/runs as described in SPEC-ARCHITECTURE.md section 4 (same origin, internal token). If background functions behave differently from the docs notes, implement Plan B and record it in docs/DECISIONS.md.
- Kill switch DAYBREAK_DISABLE_RUNS, lazy 10-minute timeout on read.
- Structured logs only: runId, nodeId, status, durationMs, tokens, errorCode. No prompt or output text in logs.

Add tests for the database-backed store with fakes where practical. Run typecheck and tests. Commit per task. Then tell me exactly what to deploy and which curl commands to run to verify on production (SPEC TESTING-AND-SUBMISSION.md section 3).
```

---

## Prompt 5 — Frontend integration (Phase 4)

Use after the AI Studio frontend has been copied into `src/` (human step H6).

```
Read AGENTS.md, docs/SPEC-ARCHITECTURE.md section 3, docs/SPEC-API.md, docs/PRD.md section 7 and Phase 4 of docs/PLAN.md.

The folder src/ now contains a frontend generated elsewhere against a mock API. Do tasks 4.1 to 4.5:
1. Remove any usage of the Gemini SDK, API keys or direct model calls, and any AI-Studio-specific code. The frontend must call only /api through the ApiClient.
2. Replace duplicated types and validation with imports from shared/.
3. Implement HttpApiClient per docs/SPEC-API.md, keep MockApiClient selectable with VITE_USE_MOCK=true. Implement the polling contract (every 1500 ms, stop after 180 s).
4. Store edit tokens and the visitor's own workflow ids in browser storage only as a convenience.
5. Make sure these states exist and work: loading, empty, error, rate limited (show retry time), runs disabled, partial failure (failed and skipped nodes), provenance degraded flag, and the saved-demo-run fallback labeled as a saved run.
6. Render model output as text or sanitized markdown only. Never raw HTML.

Do not redesign the UI; only change what is needed for the above. Run typecheck, tests and build. Commit per task. Report anything in the PRD user stories that is not yet working.
```

---

## Prompt 6 — Seeding and fallback (Phase 5)

```
Read AGENTS.md, docs/SPEC-API.md section 6, docs/SPEC-TEMPLATES.md and Phase 5 of docs/PLAN.md.

Implement POST /api/admin/seed exactly as specified (templates upsert by slug; seed runs with is_seed=true executed through the normal executor; exempt from limits and the kill switch; idempotent unless refreshRuns is true). Confirm the frontend fallback uses GET /api/workflows/:id/runs?seed=true&limit=1. Add tests. Run typecheck and tests, commit "phase-5: seeding", and give me the exact curl command to seed production using the ADMIN_TOKEN environment variable.
```

---

## Prompt 7 — Hardening and README (Phase 6)

```
Read AGENTS.md, docs/SPEC-ARCHITECTURE.md section 7, docs/TESTING-AND-SUBMISSION.md and Phase 6 of docs/PLAN.md.

1. Review the whole codebase against the security requirements and the "Security and hygiene" checklist. Fix every violation. Search the build output for secrets.
2. Make sure every asynchronous action in the frontend has loading, empty and error states.
3. Write README.md: what Daybreak is, how it uses Netlify AI Gateway and Netlify Database, architecture summary, local setup, environment variables (names only), and how to seed.
4. Produce a report listing each item of the TESTING-AND-SUBMISSION.md checklist as pass, fail or "needs human check on production".

Do not add features. Commit with "phase-6: hardening and readme".
```

---

## Debugging prompt (reuse)

```
Read AGENTS.md. Problem: <describe what you did and what you saw, paste the exact error>.
First read the relevant spec section(s) and docs/NETLIFY-NOTES.md. Reproduce the problem, find the root cause, and state it in two sentences before changing code. Make the smallest fix, add a test if it is in shared/, run typecheck and tests, and commit with "fix: ...". If the fix contradicts a spec, write it in docs/DECISIONS.md.
```

## Review prompt (plan mode, reuse before merging each phase)

```
Read AGENTS.md and the exit criteria of the current phase in docs/PLAN.md. Review the diff since the last phase commit against the specs. List: (1) spec requirements not implemented, (2) behavior that deviates from the specs, (3) security or limit violations, (4) missing tests. Do not change code.
```
