# NETLIFY NOTES

Exact Netlify syntax, file locations and CLI commands recorded from the current Netlify documentation. Fetched 2026-12-11. Every docs URL can be read as markdown by appending `.md`; index: https://docs.netlify.com/llms.txt

Per `AGENTS.md`, this file overrides the specs only for exact Netlify API syntax, file locations and CLI commands.

**Package manager: bun only.** `npm` is forbidden for local development. Where the Netlify docs show `npm install ...`, use the bun equivalent (`bun add`, `bun add -d`, `bun add -g`).

---

## 1. Netlify Database

Sources:
- https://docs.netlify.com/build/data-and-storage/netlify-database/index.md
- https://docs.netlify.com/build/data-and-storage/netlify-database/getting-started.md
- https://docs.netlify.com/build/data-and-storage/netlify-database/api.md
- https://docs.netlify.com/build/data-and-storage/netlify-database/migrations.md
- https://docs.netlify.com/build/data-and-storage/netlify-database/local-development.md
- https://docs.netlify.com/build/data-and-storage/netlify-database/cli.md
- https://docs.netlify.com/build/data-and-storage/netlify-database/billing-and-usage.md
- https://docs.netlify.com/build/data-and-storage/netlify-database/configure-sleep-on-inactivity.md

### 1.1 What it is / how to enable it

Netlify Database is a fully managed Postgres database built into the platform ("A zero-config, fully integrated Postgres database primitive"). It is available on **Credit-based plans only** (Free is a credit-based plan).

Add it to an existing project with the CLI (interactive; installs `@netlify/database`, scaffolds a starter migration, optionally seeds data):

```bash
netlify database init
```

`netlify database init --yes` accepts all defaults non-interactively.

Or manually (getting-started):

```bash
bun add @netlify/database
```

then write a migration under `netlify/database/migrations/`, write a function that queries it, run `netlify dev`, and deploy. The database can also be provisioned from the UI first: **Data & Storage > Database > Create a database manually**.

### 1.2 Getting a client and running parameterized queries in a Netlify Function

Source: https://docs.netlify.com/build/data-and-storage/netlify-database/api.md

`getDatabase()` returns a client configured for the current environment (different connector in Functions than in builds). `db.sql` is a tagged template: interpolated values are automatically parameterized (Waddler-based), which is what we use for all queries.

```ts
import { getDatabase } from "@netlify/database";

const db = getDatabase();

const userId = 42;
const users = await db.sql`SELECT * FROM users WHERE id = ${userId}`;
```

Other documented pieces:
- `getConnectionString()` returns the Postgres URL for the current environment (production DB, or the deploy preview's branch) for use with your own driver/ORM:
  ```ts
  import { getConnectionString } from "@netlify/database";
  const connectionString = getConnectionString();
  ```
- `db.pool` is a `pg.Pool` for transactions (`BEGIN` / `COMMIT` / `ROLLBACK` on one connection, `$1` placeholders):
  ```ts
  const client = await db.pool.connect();
  await client.query("INSERT INTO users (name, email) VALUES ($1, $2)", ["Ada", "ada@example.com"]);
  ```
- `sql` helpers: `sql.identifier(...)`, `sql.values(...)`, `sql.raw(...)`, `sql.unsafe(query, params?)`, `sql.default`. `.execute()`, `.stream()`, `.chunked(n)`, `.toSQL()` are available on the returned template object.
- `getDatabase({ connectionString, debug })` accepts overrides.

### 1.3 Migration files: location and naming

Source: https://docs.netlify.com/build/data-and-storage/netlify-database/migrations.md

Migrations live in **`netlify/database/migrations/`** in the project. Two supported layouts:

```text
netlify/database/migrations/
├── 20260301143000_create_users.sql
├── 20260318091500_add_posts.sql
└── 20260425103000_create_comments.sql
```

or one subdirectory per migration containing `migration.sql`:

```text
netlify/database/migrations/
├── 20260301143000_create_users/
│   └── migration.sql
```

Naming must match `<number>_<slug>`: `number` is any digit sequence defining order (sequential `0001` or a Unix timestamp), `slug` uses lowercase letters, numbers, hyphens and underscores. Migrations are sorted lexicographically and applied in order.

Scaffold with:

```bash
netlify database migrations new --description "add users table"
```

### 1.4 Applying migrations locally and in production

- **Production and deploy previews (automatic):** Netlify applies the migrations as part of the deploy lifecycle. From the migrations doc: on production deploys they are applied "immediately before the deploy is published; a failure when applying the migration will block the deploy from being published". On deploy previews they are applied to the preview's database branch before the deploy becomes available. Merged PRs therefore need no manual step.
- **Locally (manual):** the local database does not auto-apply; you run:
  ```bash
  netlify database migrations apply
  ```
  Useful companions: `netlify database migrations pull` (sync from a remote branch), `netlify database migrations reset` (drop unapplied local migrations), `netlify database status` (applied/pending), `netlify database connect` (SQL REPL), `netlify database reset` (wipe local DB).

### 1.5 Database branches

Production deploys are the only ones that reach the main database. Deploy previews get their own database branch (a copy of production data when the preview is created), so preview changes never touch production. Locally there is a single database; branches are a deploy-time concept.

### 1.6 Limits and billing that matter

Source: https://docs.netlify.com/build/data-and-storage/netlify-database/billing-and-usage.md and https://docs.netlify.com/build/data-and-storage/netlify-database/configure-sleep-on-inactivity.md

- Billing: 10 credits per compute unit, 20 credits per GB of bandwidth out. Storage is currently free.
- **Sleeping when idle:** the database pauses after inactivity and resumes on the next query ("scale to zero"). Default is **5 minutes**. On **Free** the sleep timeout is fixed at 5 minutes (min and max: 5 minutes); Pro/Enterprise can choose 15 minutes, 1 hour, 3 hours or Always on. Cold-start resume latency is "well under a second" typically, but not guaranteed.
- Free-plan limits per database/billing period: 3 databases per account, 20 branches, max 1 compute unit, **48 database compute units**, 5 GB data written, 5 GB bandwidth, 5 GB storage. Backup retention: 3 days on-schedule, last published deploy on-publish.
- Implication for Daybreak: on Free the DB sleeps after 5 minutes of idleness and has a 48-compute-unit cap per billing period; a demo should expect (sub-second) cold starts and we should not keep it busy unnecessarily.

---

## 2. Netlify Functions v2

Sources:
- https://docs.netlify.com/build/functions/overview.md
- https://docs.netlify.com/build/functions/get-started.md
- https://docs.netlify.com/build/functions/api.md
- https://docs.netlify.com/build/functions/configuration.md

### 2.1 Handler signature

Files live in `netlify/functions/` (default directory). The v2 handler receives a web `Request` and a Netlify `Context`, and returns a web `Response`:

```ts
export default async (req: Request, context: Context) => {
  return new Response("Hello, world!")
}

export const config: Config = {
  path: "/hello",
}
```

A Fetchable-module form is equivalent: `export default { fetch: (req, context) => ..., config: {...} }`. The file extension controls module format (`.mts`/`.mjs` = ESM always; `.ts`/`.js` follow the nearest `package.json` `"type"`). Function files are immutable per deploy.

### 2.2 Declaring a path with parameters and reading them

`config.path` supports URLPattern syntax, including named groups (`:id`). Named groups are exposed on `context.params`. From the docs:

```ts
export default async (req: Request, context: Context) => {
  const { city, country } = context.params

  return new Response(`You're visiting ${city} in ${country}!`)
}

export const config: Config = {
  path: "/travel-guide/:city/:country",
}
```

For Daybreak, `GET /api/runs/:id` is `path: "/api/runs/:id"` and `context.params.id` is the run id. When a custom `path` is set the function is only available there, not at `/.netlify/functions/<name>`. `method: "GET"` (or an array) restricts methods; `excludedPath`, `preferStatic` and multiple `path` values are also supported.

Observed on our xdaybreak deploy (2026-12-11): the SPA catch-all `/* -> /index.html 200` shadows function paths (redirects run before function routing), and a `config` declared with `as const` plus a single-string path was not picked up by the router. A plain object literal with `path` as an array and `method: "GET"` works, and the default `/.netlify/functions/health` URL then returns 404 as documented. See `docs/DECISIONS.md` D1 for the SPA rewrite decision.

### 2.3 Headers and client IP

- Headers: standard `Request` API, e.g. `req.headers.get("x-internal-token")`.
- Client IP: `context.ip` - "A string containing the client IP address." (Context object, https://docs.netlify.com/build/functions/api.md)
- Other Context fields: `params`, `requestId`, `geo`, `server.region`, `site`, `deploy`, `cookies`, `account`, `user`, `waitUntil()`.

### 2.4 Timeouts and other defaults

Source: https://docs.netlify.com/build/functions/configuration.md (Default values table)

| Setting | Default | Configurable? |
|---|---|---|
| Region | `cmh` (US East, Ohio) | Yes |
| Memory | 1024 MB | Yes (Pro+) |
| **Synchronous execution limit** | **60 seconds** | No |
| Scheduled execution limit | 30 seconds | No |
| Background execution limit | 15 minutes | No |
| Buffered request/response payload | 6 MB | No |
| Streamed response payload | 20 MB | No |
| Background request/response payload | 256 KB | No |

Streaming responses have a 60-second execution limit. `config.rateLimit` is documented in section 6 below.

---

## 3. Background functions

Source: https://docs.netlify.com/build/functions/background-functions.md (plus api.md "Background mode", configuration.md, environment-variables.md)

### 3.1 Naming / enabling

Two ways, both supported:
- Preferred: `background: true` in the function's `config` (or in `netlify.toml` under `[functions.<name>]`).
- Legacy filename convention: a `-background` suffix in the file name (e.g. `hello-background.mts`, or `execute-run-background.ts` as in `SPEC-ARCHITECTURE.md`). Still fully supported, but the docs say new functions should prefer `config.background`.

```ts
export default async (req: Request) => {
  // Long-running work. The client has already received a 202 response.
}

export const config: Config = {
  background: true,
  path: "/process",
}
```

### 3.2 Invocation and route

They are invoked like any other function: an HTTP request to their configured `path` (or `/.netlify/functions/<name>` if no path is set). There is no separate trigger API. Available on credit-based plans including Free.

### 3.3 Response behavior

"the platform sends a `202` response to the client immediately and the function continues running in the background" - the handler's return value is discarded, and response streaming is not supported. If invocation returns an error, "a retry happens after one minute. If it fails again, another retry happens two minutes later."

### 3.4 Maximum duration

**15 minutes** (background execution limit, not configurable). Payload limit for background request/response is 256 KB - so the trigger body must stay small (Daybreak sends `{ runId }`).

### 3.5 AI Gateway environment variables inside them

Yes. https://docs.netlify.com/build/functions/environment-variables.md: Netlify environment variables "are accessible when you run Netlify Functions, including scheduled functions and background functions", and AI Gateway keys are automatically set on credit-based plans. The AI Gateway overview says the variables are set "in all Netlify compute contexts". (Test this in the deployed site; locally the CLI provides them too.)

---

## 4. AI Gateway

Sources:
- https://docs.netlify.com/build/ai-gateway/overview.md
- https://docs.netlify.com/build/ai-gateway/quickstart-for-ai-gateway.md
- https://docs.netlify.com/build/functions/environment-variables.md

### 4.1 How the Anthropic SDK picks up the environment variables

Netlify injects `ANTHROPIC_API_KEY` and `ANTHROPIC_BASE_URL` into every function runtime, so the SDK needs no arguments:

```js
import Anthropic from '@anthropic-ai/sdk';

const anthropic = new Anthropic();
// No API key or base URL configuration needed - automatically uses:
// process.env.ANTHROPIC_API_KEY and process.env.ANTHROPIC_BASE_URL
```

Injected names: `OPENAI_API_KEY`/`OPENAI_BASE_URL`, `ANTHROPIC_API_KEY`/`ANTHROPIC_BASE_URL`, `GEMINI_API_KEY`/`GOOGLE_GEMINI_BASE_URL`, `OPENROUTER_API_KEY`/`OPENROUTER_BASE_URL`, `TYPESAFE_API_KEY`/`TYPESAFE_BASE_URL`, plus `NETLIFY_AI_GATEWAY_KEY`/`NETLIFY_AI_GATEWAY_URL`. They are **not overwritten if you have already set the same variables** at project or team level - so a stale `ANTHROPIC_API_KEY`/`ANTHROPIC_BASE_URL` must be deleted for the Gateway to be used (matches `SPEC-ARCHITECTURE.md` §5).

### 4.2 What has to happen before it works

- The project must be on a credit-based plan (Free qualifies).
- **A production deploy is required first**: "A project must have a production deploy for the AI Gateway to activate" (limitations: "Using the AI Gateway requires that the site has had at least one production deployment in the past"). Deploy a stub early.
- Do not set your own provider keys.
- `netlify deploy --prod` (or a Git-connected deploy) publishes it.

### 4.3 Supported model ids (Anthropic, served directly)

From the model table in https://docs.netlify.com/build/ai-gateway/overview.md: `claude-fable-5`, `claude-fable-5-1`, `claude-fable-5-2`, `claude-haiku-4-5`, `claude-haiku-4-5-20251001`, **`claude-haiku-5-5`**, `claude-opus-4-5`, `claude-opus-4-5-20251101`, `claude-opus-4-6`, `claude-opus-4-7`, `claude-opus-4-8`, `claude-opus-5`, `claude-opus-5-5`, `claude-sonnet-4-6`, `claude-sonnet-5`, `claude-sonnet-5-5`. The default model id `claude-haiku-5-5` used by Daybreak is on the list. (Many OpenAI/Gemini/Meta/TypeSafe models and OpenRouter-routed models are also listed.)

### 4.4 Rate limits

AI Gateway rate limits are per team, across all projects, per minute, measured in credits:

| Plan | Limit per minute (credits) |
| --- | --- |
| Free | 90 |
| Personal | 450 |
| Pro | 1,800 |
| Enterprise | 9,000 |

$1 of model usage = 180 credits. So on Free, roughly $0.50 of model usage per minute. Other limitations: 200k-token context window, no batch inference, no request-header pass-through, no explicit Gemini caching.

---

## 5. Local development

Sources:
- https://docs.netlify.com/api-and-cli-guides/cli-guides/get-started-with-cli.md
- https://docs.netlify.com/api-and-cli-guides/cli-guides/local-development.md
- https://docs.netlify.com/build/data-and-storage/netlify-database/local-development.md
- https://docs.netlify.com/build/frameworks/framework-setup-guides/vite.md

Install and authenticate:

```bash
bun add -g netlify-cli
netlify login
```

Link the local project to the Netlify site (writes `siteId` to `.netlify/state.json`):

```bash
netlify link
```

(`netlify init` for a new site / continuous deployment; `netlify clone <repo>` to clone and link in one step; or set `NETLIFY_SITE_ID` in the environment.)

Run everything locally:

```bash
netlify dev
```

`netlify dev` starts the dev server and "the local database as part of `netlify dev` and shuts it down when the dev server stops", proxies Functions, applies redirects/headers/env vars, and provides the AI Gateway environment variables (CLI has full AI Gateway support). Then:

```bash
netlify database migrations apply
netlify database status
netlify database connect
```

Alternative for Vite projects: the `@netlify/vite-plugin` emulates functions, Database, AI Gateway, blobs, redirects, env vars etc. directly in the Vite dev server (no `netlify dev`):

```bash
bun add -d @netlify/vite-plugin
```

```js
import netlify from "@netlify/vite-plugin";

export default {
  plugins: [netlify()],
};
```

Deploy: `netlify deploy` (draft) or `netlify deploy --prod` (production).

---

## 6. Rate limiting rules for sites / `/api` paths

Source: https://docs.netlify.com/manage/security/secure-access-to-sites/rate-limiting.md

- **Code-based rules (all plans)** are set per function in its exported `config`, and the function **must have a `path`**. Limits for functions **cannot** be defined in `netlify.toml`.
- **UI-based, project-level rules** (targeting by path/IP/geo/header/cookie, team-wide policy) are **Enterprise with High-Performance Edge only**.
- Free/Personal plans allow **2 code-based rules per project**; Pro/Enterprise 5; Enterprise HP Edge 100.

Serverless function example from the docs:

```ts
export const config: Config = {
  path: "/",
  rateLimit: {
    windowLimit: 100,
    windowSize: 60,
    aggregateBy: ["ip", "domain"],
  }
};
```

`config.rateLimit` properties: `action` (`'rate_limit'` → 429, or `'rewrite'`), `aggregateBy` (`'domain'` or `'ip'` or both), `to` (rewrite target), `windowSize` (seconds), `windowLimit` (max requests per window). Enterprise can aggregate by domain only.

Redirects in `netlify.toml` can also have rate limits:

```toml
[[redirects]]
  from = "/search"
  to = "https://api.mysearch.com"
  status = 200
  force = true
    [redirects.rate_limit]
    window_limit = 50
    window_size = 60
    aggregate_by = ["ip", "domain"]
```

Enforcement is not immediate: after a client crosses the threshold it can take up to 10 seconds before requests are blocked.

Implication: on Free we can protect at most two function paths with Netlify rules (e.g. `/api/runs` and `/api/workflows`) via `config.rateLimit`; there is no project-level `/api/*` option on our plan. App-level limits in `SPEC-API.md` remain mandatory.

---

## 7. `netlify.toml` for a Vite SPA

Sources:
- https://docs.netlify.com/build/frameworks/overview.md (Vite: build command `vite build`, publish `dist`)
- https://docs.netlify.com/build/frameworks/framework-setup-guides/vite.md (suggested build script, publish `dist`)
- https://docs.netlify.com/manage/routing/redirects/rewrites-proxies.md (SPA rewrite)
- https://docs.netlify.com/build/configure-builds/file-based-configuration.md

```toml
[build]
  command = "bun run build"   # docs' Vite default is `vite build`; this repo uses bun
  publish = "dist"

[[redirects]]
  from = "/*"
  to = "/index.html"
  status = 200
```

The rewrite must be the **last** redirect rule. It does not shadow URLs that actually exist (existing static files and function paths win), so `/api/*` functions keep working; the docs' `_redirects` equivalent is `/*  /index.html  200`. If needed, an explicit exclusion can be added with `force` rules, but plain non-forced rewrites are the documented SPA setup.

Optional `[dev]` overrides if framework detection misbehaves:

```toml
[dev]
  command = "bun run dev"
  targetPort = 5173
  port = 8888
  framework = "#custom"
```

---

## Differences from the specs

Checked against `docs/SPEC-*.md` (and `AGENTS.md` where it affects Netlify syntax). No hard contradiction was found; these are the points where the docs add detail, constrain a spec choice, or conflict with a spec assumption:

1. **Migrations location/format (`SPEC-DATA-MODEL.md` §1, `SPEC-ARCHITECTURE.md` layout):** specs leave `<migrations directory>` unspecified. Docs mandate `netlify/database/migrations/` with `<number>_<slug>` names, as `*.sql` or `<name>/migration.sql`.
2. **Rate limiting (`SPEC-API.md` §7):** the "project-level option" does not exist on our plan. Project-wide UI rules are Enterprise-with-HP-Edge only; Free allows only 2 code-based per-function rules (`config.rateLimit`, function must declare `path`), and function rate limits cannot be in `netlify.toml`. Plan: apply them to `/api/runs` and `/api/workflows`; app-level limits stay mandatory.
3. **Build command (`SPEC-ARCHITECTURE.md` §8 says `npm run build`)** conflicts with `AGENTS.md` (bun as package manager). Bun 1.x is available in the build image, so `bun run build` is the consistent choice; docs' Vite defaults are `vite build` with publish `dist`.
4. **Background executor naming (`SPEC-ARCHITECTURE.md` layout: `execute-run-background.ts`):** the `-background` suffix still works but the docs now prefer `config.background = true`. Either is valid; note the 256 KB background payload limit and that the handler's return value is discarded.
5. **Sync timeout (`SPEC-ARCHITECTURE.md` §4 Plan B "check the docs for the limit"):** it is 60 seconds, non-configurable. A full run executed inline in `POST /api/runs` must finish within 60 s.
6. **AI Gateway activation (`SPEC-ARCHITECTURE.md` §6):** confirmed - at least one production deploy is required before the Gateway works; also confirmed that pre-set `ANTHROPIC_*` variables override the Gateway and must be removed. Free plan is 90 credits/minute for the whole team.
7. **Database availability (`SPEC-ARCHITECTURE.md`):** on Free the database sleeps after 5 minutes idle (not configurable on Free) and has a 48-compute-unit cap per billing period; deploy previews get separate database branches, production deploys are the only ones reaching the main database.
8. **Local dev (`AGENTS.md` commands):** `bun run dev` via `netlify dev` is valid and provides Functions, Database and AI Gateway; the docs additionally allow `@netlify/vite-plugin` to emulate the same primitives in the Vite dev server without `netlify dev`. Also, env vars declared in `netlify.toml` are **not** available to functions - secrets must be set in the UI/CLI (consistent with `SPEC-ARCHITECTURE.md` §5).
