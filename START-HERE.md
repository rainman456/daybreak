# START HERE — Daybreak spec pack

Deadline: Monday 2026-12-14, 11:59pm PT. Freeze features Sunday 2026-12-13.

## Folder layout to create in your repository

```
AGENTS.md
START-HERE.md
docs/
  PRD.md
  PLAN.md
  SPEC-ARCHITECTURE.md
  SPEC-DATA-MODEL.md
  SPEC-API.md
  SPEC-GRAPH-ENGINE.md
  SPEC-TEMPLATES.md
  TESTING-AND-SUBMISSION.md
  OPENCODE-PROMPTS.md
  AI-STUDIO-BRIEF.md
```

## Order of work

1. Today (Thu): create the repo with these files. In OpenCode run Prompt 0 and Prompt 1 from `docs/OPENCODE-PROMPTS.md`. Do the human steps H2–H4 in `docs/PLAN.md` (Git push, Netlify site, env vars, first production deploy) so AI Gateway activates early. Then run Prompt 1B.
2. In parallel (Thu/Fri): open Google AI Studio and paste `docs/AI-STUDIO-BRIEF.md` (the part after "PASTE FROM HERE"). Iterate until it works against the mock data.
3. Fri: OpenCode Prompts 2 and 3. Sat: Prompt 4, then Prompt 5 after copying the AI Studio export into `src/`.
4. Sun: Prompts 6 and 7, seed production, run the checklist in `docs/TESTING-AND-SUBMISSION.md`, freeze.
5. Mon: verify in a private window and submit.

## Rules of thumb

- Do not paste several OpenCode prompts at once; one phase at a time.
- UI design is deliberately unspecified. Let the tools choose it.
- If anything in the Netlify docs contradicts these files, the agent follows the docs and records the deviation in `docs/DECISIONS.md`.
