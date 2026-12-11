# AGENTS.md

## Project

**Daybreak** is a hosted tool where a team builds a small workflow graph (inputs → AI steps → one brief), runs it, and gets a team brief in which every line is traceable to the nodes that produced it.

Built for the Netlify Unwrapped hackathon, week 2, theme **Work tools**. Featured primitives: **Netlify AI Gateway** and **Netlify Database**. Both must be used for core functionality.

- Submission deadline: **Monday 2026-12-14, 11:59pm PT**.
- After the final submission, **no new production deploys** until winners are announced on 2026-12-18.

## Source-of-truth order

If two documents conflict, follow the higher one, and record the conflict in `docs/DECISIONS.md` (create it if missing).

1. `docs/SPEC-GRAPH-ENGINE.md`
2. `docs/SPEC-API.md`
3. `docs/SPEC-DATA-MODEL.md`
4. `docs/SPEC-ARCHITECTURE.md`
5. `docs/SPEC-TEMPLATES.md`
6. `docs/PRD.md`
7. `docs/NETLIFY-NOTES.md` (written by the agent in Prompt 0; it overrides the specs only for exact Netlify API syntax, file locations and CLI commands)

Plan and task order: `docs/PLAN.md`. Test and submission checklists: `docs/TESTING-AND-SUBMISSION.md`.

Read only the documents relevant to the current task. Do not load every document into context for every task.

## Hard rules

1. Every model call goes through **Netlify AI Gateway**. No other AI provider, no direct provider endpoints, no API keys in code, config or the repository. Do not set `ANTHROPIC_API_KEY` or `ANTHROPIC_BASE_URL` anywhere; the AI Gateway injects them at runtime.
2. All model calls happen server-side in Netlify Functions. The frontend never calls a model.
3. All persistence uses **Netlify Database** (Postgres). No other database, no local files, no browser storage as a source of truth. Browser storage may only hold per-visitor convenience data (edit tokens, list of the visitor's own workflow ids).
4. **Do not invent Netlify APIs.** Before using the Database client, migrations, background functions, function path parameters, rate limiting or local development, read the current Netlify docs and record the exact syntax in `docs/NETLIFY-NOTES.md`. Any docs URL can be fetched as markdown by appending `.md`. Index: https://docs.netlify.com/llms.txt
5. The UI is **not specified** in these documents. Implement the functional behavior described, choose sensible visual and layout defaults yourself, and do not ask questions about design.
6. Treat all user-supplied text as untrusted: validate with zod, enforce the limits in `shared/limits.ts`, wrap upstream text in delimiters when building prompts, and never render model output as raw HTML.
7. Never commit secrets. Secrets live in Netlify environment variables only.
8. Do not log full prompts, inputs or outputs. Log ids, statuses, durations and token counts.
9. Do not expand scope. Non-goals in `docs/PRD.md` stay non-goals.

## Stack

- TypeScript everywhere (`strict: true`, no `any` without a comment explaining why).
- Frontend: Vite + React + `@xyflow/react`.
- Backend: Netlify Functions (v2 syntax: `export default async (req, context)` plus `export const config`), one background function for run execution.
- Validation: `zod`. Tests: `vitest`.
- Model SDK: `@anthropic-ai/sdk`, constructed with no arguments (`new Anthropic()`), so it picks up the AI Gateway environment variables.
- Default model id: `claude-haiku-5-5`, overridable with env var `DAYBREAK_MODEL`.
- Package manager: bun.

## Commands (create these bun scripts in Phase 0)

- `bun run dev` — local development through the Netlify CLI so Functions, Database and AI Gateway work locally.
- `bun run build`
- `bun run typecheck`
- `bun test`
- `bun run lint` (optional, only if configured)

## Repository layout

See `docs/SPEC-ARCHITECTURE.md`. Summary:

- `src/` — frontend
- `shared/` — pure TypeScript used by both frontend and functions (graph types, zod schemas, validation, limits, graph utilities, templates data). No Node-only or browser-only imports.
- `netlify/functions/` — HTTP handlers and the background executor
- `docs/` — specs and plan

## Conventions

- Keep handlers thin. Put logic in `shared/` (pure) or `netlify/functions/lib/` (I/O).
- The graph execution engine takes its dependencies (model client, persistence callbacks, clock) as parameters so it can be unit-tested with fakes.
- One error envelope for every API error (see `docs/SPEC-API.md`). Never leak stack traces or SQL errors to clients.
- All timestamps are UTC ISO-8601 strings in the API.
- Use parameterized SQL only.
- Small files, explicit names, no dead code.

## Working agreement

- Work on one task at a time, in the order in `docs/PLAN.md`.
- After each task: run `bun run typecheck` and `bun test`, fix failures, tick the task's checkbox in `docs/PLAN.md`, then commit with a message of the form `phase-N: short description`.
- When a phase ends, verify its **exit criteria** in `docs/PLAN.md` before starting the next phase.
- If blocked by missing information, a missing credential or a human-only step (see "Human steps" in `docs/PLAN.md`), stop and say exactly what is needed. Do not guess.
- If a Netlify doc contradicts a spec, follow the doc, write the deviation to `docs/DECISIONS.md`, and continue.

## Definition of done (per task)

- Typecheck and tests pass.
- New logic in `shared/` has unit tests.
- No secrets, no debug leftovers, no unused code.
- Loading, empty and error states exist for every asynchronous action in the frontend.
- The PLAN checkbox is ticked.
