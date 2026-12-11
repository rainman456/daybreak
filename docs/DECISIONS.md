# DECISIONS

## D1 - SPA fallback is scoped to client routes, not `/*` (2026-12-11)

`docs/SPEC-ARCHITECTURE.md` §3 asks for a catch-all `/* -> /index.html 200` rewrite. Verified on the deployed site: Netlify's redirect engine runs before function path routing, so the catch-all also rewrites `/api/*` to `index.html` (`GET /api/health` returned the SPA HTML instead of the function). An identity passthrough (`/api/* -> /api/:splat`) made it worse (404).

Decision: `netlify.toml` rewrites only the actual client routes (`/w/*`, `/r/*`) to `/index.html`; `/` is served by the static `index.html`. `/api/*` is left unmatched, so functions declared with `config.path` receive their requests (verified: `/api/health` returns `{"ok":true,"runsEnabled":true}`).

Consequence: unknown paths return Netlify's 404 page instead of the SPA. If a catch-all is needed later, every API route must be explicitly redirected to its function above the catch-all.

## D2 - Build command uses bun (2026-12-11)

`docs/SPEC-ARCHITECTURE.md` §8 says `npm run build`, but `AGENTS.md` sets bun as the package manager (npm is forbidden locally). `netlify.toml` uses `bun run build`; Bun 1.x is available in the Netlify build image.

## Phase 1 ambiguities (SPEC-GRAPH-ENGINE / SPEC-TEMPLATES)

- **D3 - `applyInputOverrides` does not throw on limit violations.** The spec says it "re-validates limits", but `SPEC-API.md` §3 validates the resulting graph afterwards and returns 400 itself. Implemented as a pure override application (unknown ids and non-input nodes ignored); the caller runs `validateGraph`.
- **D4 - `parseBrief` vs the brief retry.** `parseBrief(raw, allowedSources)` parses, sanitizes sources and returns `{ ok: false }` on failure; the retry with the extra sentence and the paragraph fallback live in the brief node of `executeRun` (it owns the model client). `fallbackBrief` is exported separately.
- **D5 - `UNREACHABLE_TO_BRIEF` is only checked when exactly one brief node exists.** Otherwise every node would report it in addition to `BRIEF_COUNT_INVALID`.
- **D6 - Node id format is enforced by the zod schema, not `validateGraph`.** §1 constrains ids (1-32 chars, `[a-zA-Z0-9_-]`) but §3 defines no validation code for it.
- **D7 - `Clock` includes `sleep(ms)`.** The 1500 ms retry delay must be deterministic in tests, and deps are limited to model, store and clock.
- **D8 - Token totals count every model call**, including a brief retry's first attempt and calls made by nodes that end up failing.
- **D9 - Run-level `errorCode`** is the first node failure's code (or `UPSTREAM_FAILED` when the only problem is skipped nodes); run `errorMessage` is a short safe message.
- **D10 - Template test "seed creation is idempotent" is deferred to Phase 5**, because it needs the seed endpoint and database. The template tests assert unique slugs instead; the full upsert-twice test belongs with `POST /api/admin/seed`.
- **D11 - Templates apply `layoutGraph` at module definition time.** `position` is required by the `Graph` type, so the template modules run `layoutGraph` once at import instead of the seed code doing it later; the stored graph is identical.

## Phase 2 verification (2026-12-11, local `netlify dev` + curl)

Environment: `netlify dev --no-open` (local server on `http://localhost:8888`), local database migrated with `netlify database migrations apply`. Request bodies were kept in files under `%TEMP%\opencode` (`wf.json`, `update.json`, `run.json`) to avoid PowerShell quoting issues.

```powershell
# health
curl.exe -s -w "`n[%{http_code}]`n" http://localhost:8888/api/health

# create a workflow: 201, returns { workflow, editToken }
curl.exe -s -w "`n[%{http_code}]`n" -X POST http://localhost:8888/api/workflows `
  -H "content-type: application/json" --data-binary "@$env:TEMP\opencode\wf.json"

# update without the edit token: the function returns 403 (see note below)
curl.exe -s -w "`n[%{http_code}]`n" -X PUT http://localhost:8888/api/workflows/<WORKFLOW_ID> `
  -H "content-type: application/json" --data-binary "@$env:TEMP\opencode\update.json"

# update with the edit token: 200, workflow name changed
curl.exe -s -w "`n[%{http_code}]`n" -X PUT http://localhost:8888/api/workflows/<WORKFLOW_ID> `
  -H "content-type: application/json" -H "x-edit-token: <EDIT_TOKEN>" `
  --data-binary "@$env:TEMP\opencode\update.json"

# create a run (run.json = {"workflowId":"<WORKFLOW_ID>"}): 201, status "queued", node runs "pending"
curl.exe -s -w "`n[%{http_code}]`n" -X POST http://localhost:8888/api/runs `
  -H "content-type: application/json" --data-binary "@$env:TEMP\opencode\run.json"

# read the run back: 200 with cache-control: no-store
curl.exe -s -i http://localhost:8888/api/runs/<RUN_ID>
```

Results: `GET /api/health` 200 `{"ok":true,"runsEnabled":true}`; workflow create 201; update with token 200; run create 201 (`queued`, all node runs `pending` with `upstreamNodeIds`); run read 200 with `cache-control: no-store`.

Note: for the missing/wrong token the function logs show `Response with status 403`, but the local dev proxy then retries the pretty-URL variants (`.html`, `.htm`, `/index.html`, `/index.htm`) and returns the final 404 to the client. This is a `netlify dev` quirk; the handler's 403 is what production returns.
