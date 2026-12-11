# PLAN — Daybreak build plan

Deadline: **Monday 2026-12-14, 11:59pm PT.** Internal freeze: **Sunday 2026-12-13 end of day** (all features done and deployed). Monday is for verification and submission only.

Two parallel tracks:

- **Track A (OpenCode)**: shared engine, database, API, executor, templates, seeding, hardening.
- **Track B (Google AI Studio)**: the frontend, built against `MockApiClient` using `docs/AI-STUDIO-BRIEF.md`, then merged into the repository and switched to the real API.

Tick each checkbox when done. A phase is complete only when its **exit criteria** are verified.

## Human steps (agents cannot do these)

- [x] H1. Confirm eligibility in the Official Rules for the entrant's country.
- [x] H2. Create the Git repository (e.g. on GitHub) and push the scaffold.
- [x] H3. Create a Netlify site from the repository; confirm AI Gateway and Netlify Database are available to the site.
- [x] H4. Set environment variables `ADMIN_TOKEN`, `INTERNAL_TOKEN`, `CLIENT_HASH_SALT` (long random strings) in the Netlify site settings. Make sure `ANTHROPIC_API_KEY` and `ANTHROPIC_BASE_URL` are not set.
- [x] H5. After the first production deploy, call `POST /api/admin/seed` with `{ "templates": true, "runs": true }` and the admin token.
- [x] H6. Generate the frontend in Google AI Studio and export it into the repository (Track B).
- [ ] H7. Submit the entry (fields in `docs/TESTING-AND-SUBMISSION.md`).

## Phase 0 — Netlify notes, scaffold, stub deploy (Thu Dec 10)

- [x] 0.1 Prompt 0: write `docs/NETLIFY-NOTES.md` from the current Netlify docs (no code).
- [x] 0.2 Scaffold Vite + React + TypeScript, `shared/`, `netlify/functions/`, `netlify.toml` with SPA redirect, npm scripts from `AGENTS.md`, vitest, `.env.example`, `.gitignore`.
- [x] 0.3 Add `health` function and a placeholder page.
- [x] 0.4 Add the first migration (`SPEC-DATA-MODEL.md` §1) in the location the docs require.
- [x] 0.5 Human H2–H4: push, connect Netlify, set env vars, deploy to production (this also activates AI Gateway).
- [x] 0.6 Add a temporary smoke function or script proving one AI Gateway call succeeds in production, then remove it.

Exit criteria: production URL serves the placeholder; `GET /api/health` returns `{ ok: true }`; the migration is applied in the production database; one AI Gateway call succeeded from production.

## Phase 1 — Shared engine (Thu night / Fri Dec 11) [Track A]

- [x] 1.1 `shared/limits.ts` and zod schemas (`graph.schema.ts`).
- [x] 1.2 `validateGraph` with every code in `SPEC-GRAPH-ENGINE.md` §3 + tests.
- [x] 1.3 Graph utilities (`topoLevels`, `upstreamOf`, `ancestorsOf`, `provenanceChain`, `applyInputOverrides`, `layoutGraph`) + tests.
- [x] 1.4 Prompt/format helpers (upstream block formatting and escaping) + tests.
- [x] 1.5 `parseBrief` with all fallbacks + tests.
- [x] 1.6 `executeRun` with injected `ModelClient` and store + tests (concurrency, failure skipping, retry, idempotency).
- [x] 1.7 Templates data (`SPEC-TEMPLATES.md`) + template validation tests.
- [x] 1.8 `shared/api.types.ts`.

Exit criteria: `npm test` and `npm run typecheck` pass; all required tests in `SPEC-GRAPH-ENGINE.md` §8 exist.

## Phase 1B — Frontend in AI Studio (Fri Dec 11) [Track B, parallel]

- [ ] 1B.1 Paste `docs/AI-STUDIO-BRIEF.md` into AI Studio and generate the app against the mock client.
- [ ] 1B.2 Iterate until every view and state in the brief works with the mock client.
- [ ] 1B.3 Export the code; keep `src/` structure compatible with `SPEC-ARCHITECTURE.md`.

Exit criteria: with `VITE_USE_MOCK=true` a visitor can open a template, edit, save, run, watch progress, and inspect provenance, all against mock data.

## Phase 2 — Database layer and API (Fri Dec 11) [Track A]

- [x] 2.1 `lib/db`: Database client wrapper and the queries in `SPEC-DATA-MODEL.md` §3.
- [x] 2.2 `lib/http` (JSON helpers, error envelope, zod parsing), `lib/auth` (token hashing, constant-time compare), `lib/ratelimit`.
- [x] 2.3 Workflow endpoints (list, get, create, update, runs list).
- [x] 2.4 `POST /api/runs` and `GET /api/runs/:id` (creation and reading only; execution comes next).
- [x] 2.5 Handler tests with a fake database where practical.

Exit criteria: with `curl`, a workflow can be created, updated with the edit token (403 without it), and a run can be created and read back in `queued` state with all node runs `pending`.

## Phase 3 — Executor and AI Gateway (Sat Dec 12) [Track A]

- [ ] 3.1 `lib/model.ts`: Anthropic SDK client against AI Gateway with the error mapping in `SPEC-GRAPH-ENGINE.md` §5.3.
- [ ] 3.2 `execute-run-background.ts`: claims the run and calls `executeRun` with the real model client and the database store.
- [ ] 3.3 Trigger from `POST /api/runs` (Plan B in `SPEC-ARCHITECTURE.md` §4 if needed).
- [ ] 3.4 `DAYBREAK_DISABLE_RUNS` kill switch and global/per-client limits.
- [ ] 3.5 Lazy timeout rule on read.
- [ ] 3.6 Deploy and run a real template end to end on production (use a temporary hand-made workflow via `curl` if templates are not seeded yet).

Exit criteria: a run created by `curl` on production reaches `succeeded`, every node has input/output, the brief has segments with valid sources, and token counts are stored.

## Phase 4 — Frontend integration (Sat Dec 12) [merge of tracks]

- [ ] 4.1 Copy the AI Studio frontend into `src/`; remove any Gemini SDK usage, API keys or direct model calls.
- [ ] 4.2 Replace local type copies with imports from `shared/`.
- [ ] 4.3 Implement `HttpApiClient` against `SPEC-API.md`; keep `MockApiClient` behind `VITE_USE_MOCK`.
- [ ] 4.4 Wire validation to `validateGraph`, run polling per the contract, edit-token storage in browser storage, "my workflows" list.
- [ ] 4.5 Verify all states: loading, empty, error, rate-limited, partial failure, degraded provenance, saved demo run fallback.

Exit criteria: the full flow works on a Netlify deploy preview or production using real data, with no console errors in the happy path.

## Phase 5 — Templates, seeding, fallback (Sun Dec 13)

- [ ] 5.1 `POST /api/admin/seed` (templates upsert, seed runs).
- [ ] 5.2 Fallback behavior: on `RATE_LIMITED`, `RUNS_DISABLED` or run failure the UI offers the latest seed run (`GET /api/workflows/:id/runs?seed=true&limit=1`) labeled as saved.
- [ ] 5.3 Human H5: seed production; verify all three templates have a succeeded seed run.
- [ ] 5.4 Flip `DAYBREAK_DISABLE_RUNS=true` once to verify the fallback, then set it back.

Exit criteria: all three templates open and display a saved run immediately; fallback verified.

## Phase 6 — Hardening, README, verification (Sun Dec 13, freeze at end of day)

- [ ] 6.1 Security review against `SPEC-ARCHITECTURE.md` §7 (tokens, escaping, rendering, logging).
- [ ] 6.2 Run the full checklist in `docs/TESTING-AND-SUBMISSION.md` §2 on production.
- [ ] 6.3 `README.md`: what it is, how it uses AI Gateway and Database, how to run locally, architecture summary, link to this plan.
- [ ] 6.4 Final production deploy from the main branch.

Exit criteria: every item in `TESTING-AND-SUBMISSION.md` §2 is ticked.

## Phase 7 — Submission (Mon Dec 14)

- [ ] 7.1 Re-verify the live URL in a private window (fresh browser, no stored data).
- [ ] 7.2 Human H7: submit with the prepared fields. Submit well before 11:59pm PT.
- [ ] 7.3 After submitting: no further production deploys until Dec 18.

## Cut list (apply in this order if behind schedule)

1. Stretch items (`PRD.md` §9).
2. Editing by non-owners and the edit-token flow (keep: templates run read-only; "save as my workflow" can be dropped).
3. The run history list (keep individual run links).
4. Adding and deleting nodes in the editor (keep: edit text, prompts and labels of existing nodes, and re-run with input overrides).

Never cut: AI Gateway execution, Database persistence, the three templates, seeded demo runs, provenance view, validation, error handling, the storage notice (FR-7).
