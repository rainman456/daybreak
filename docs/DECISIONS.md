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

## Phase 3 notes (2026-12-11)

- **D12 - node runs are created twice by design.** `SPEC-GRAPH-ENGINE.md` §5.4 has `executeRun` create the node_run rows, while `SPEC-API.md` §3 also creates them at run creation. The executor store uses `insert ... on conflict (run_id, node_id) do nothing`, so the executor is idempotent and reuses the rows the API created.
- **D13 - background functions work; Plan B not needed.** Verified locally: `execute-run-background` (config `background: true`, path `/api/internal/execute-run`) received the POST from `POST /api/runs`, claimed the run, persisted every node transition and finished the run. No Plan B.
- **D14 - local AI Gateway calls are blocked on the Free tier.** In local `netlify dev`, the model call returns `403 Direct AI Gateway access is not available on the free tier (path: /.netlify/ai/v1/messages, type: disabled)`. The production smoke call in Phase 0 succeeded on the same account, so this is a local-dev limitation, not a code issue: full successful runs can only be verified on the deployed site. Locally the failure path was verified (failed ai node, skipped brief, run failed, structured logs only).
- **D15 - retryability lives in `ModelError`.** The spec's §5.3 table maps both retryable 5xx and non-retryable other-4xx to `UPSTREAM_ERROR`, so `ModelError` carries a `retryable` flag; the engine retries once (after `clock.sleep(1500)`) only when it is set.

## Phase 5 notes (2026-12-12)

- **D16 - seed runs execute through the background executor.** `POST /api/admin/seed` creates the seed run rows (is_seed = true) and triggers `/api/internal/execute-run` the same way `POST /api/runs` does, instead of awaiting `executeRun` inline: three template runs would exceed the synchronous function timeout. The response therefore returns run ids while the runs finish asynchronously. `refreshRuns` adds new seed runs without deleting the old ones; the newest run wins in `?seed=true&limit=1`.

## Phase 6 notes (2026-12-12)

- **D17 - extended thinking is disabled for model calls.** The default model thinks before answering, and on longer extraction prompts the thinking block consumed the entire `max_tokens` budget, so the response contained no text block and the node failed with `MODEL_EMPTY_OUTPUT` (confirmed on production: `stop=max_tokens blocks=thinking out=400`). `createAnthropicModelClient` now sends `thinking: { type: "disabled" }` so the node's budget produces text. The rest of the call shape matches `SPEC-GRAPH-ENGINE.md` §5.2.

## Slack/Discord sharing (2026-12-12, post-freeze scope override)

- **D18 - webhook sharing prototype added by explicit owner direction.** `PRD.md` §6 lists Slack integrations as a non-goal and `AGENTS.md` rule 9 says non-goals stay non-goals; the owner explicitly overrode this to make the submission stand out. Scope kept minimal: a "Send to Slack or Discord" box on every finished brief posts through `POST /api/share/webhook`, which only relays to `hooks.slack.com` or Discord `api/webhooks` URLs (host allowlist, 10 s timeout) and never logs the URL. The visitor's webhook URL is stored only in browser storage (`daybreak:shareWebhookUrl:v1`), never in the database. No per-client rate limit on the relay in this prototype.

## Year in review template (2026-12-12, owner-directed)

- **D19 - fourth template added.** `SPEC-TEMPLATES.md` defines exactly three templates; the owner asked for a "Year in review" template. It follows the same rules (validates with zero issues, one brief, <= 8 nodes, brief cites only direct upstreams) and lives in `shared/templates/year-in-review.ts`. The templates test now expects four. The frontend mock fixtures still contain three templates; `VITE_USE_MOCK` previews will not show the fourth until someone adds it there.
