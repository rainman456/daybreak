# DECISIONS

## D1 - SPA fallback is scoped to client routes, not `/*` (2026-12-11)

`docs/SPEC-ARCHITECTURE.md` §3 asks for a catch-all `/* -> /index.html 200` rewrite. Verified on the deployed site: Netlify's redirect engine runs before function path routing, so the catch-all also rewrites `/api/*` to `index.html` (`GET /api/health` returned the SPA HTML instead of the function). An identity passthrough (`/api/* -> /api/:splat`) made it worse (404).

Decision: `netlify.toml` rewrites only the actual client routes (`/w/*`, `/r/*`) to `/index.html`; `/` is served by the static `index.html`. `/api/*` is left unmatched, so functions declared with `config.path` receive their requests (verified: `/api/health` returns `{"ok":true,"runsEnabled":true}`).

Consequence: unknown paths return Netlify's 404 page instead of the SPA. If a catch-all is needed later, every API route must be explicitly redirected to its function above the catch-all.

## D2 - Build command uses bun (2026-12-11)

`docs/SPEC-ARCHITECTURE.md` §8 says `npm run build`, but `AGENTS.md` sets bun as the package manager (npm is forbidden locally). `netlify.toml` uses `bun run build`; Bun 1.x is available in the Netlify build image.
