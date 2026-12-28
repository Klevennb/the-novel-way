# Host the app on Cloudflare Workers static assets at exact file paths

Accepted December 28, 2026, after the first Cloudflare deployment of v0.1.0.

The browser app is a set of static files in `dist/`. Its pages expect to be
served at their exact paths: `src/app/book-route.ts` matches
`location.pathname` against `/setup.html`, `/writing.html` and the other
pages, and offline preparation (`scripts/offline-worker.js`) stores each
built file only if fetching it returns a direct, non-redirected response.
`vite dev`, `vite preview` and the offline test server all serve files this
way.

## What broke

Cloudflare now creates new Pages projects as Workers, so v0.1.0 was deployed
as Workers static assets with default settings. The default
`html_handling: "auto-trailing-slash"` answers `/setup.html` with a 307
redirect to `/setup`. Two failures followed:

- **Start New Novel** went to `/setup`, which no route matches, so the page
  sent the author straight back to the bookshelf.
- Offline preparation refused every redirected page and always reported
  "Offline preparation is incomplete". Retrying could not succeed.

No book data was changed: both failures stop before anything is written.

## Decision

The root `wrangler.jsonc` hosts `dist/` with `html_handling: "none"`, so every
file is served at its exact path. With that setting Cloudflare no longer
serves `index.html` at `/`, so a small Worker (`hosting/worker.ts`) handles
`/` only (`run_worker_first: ["/"]`) and returns `index.html` without a
redirect. A missing file stays a 404, so offline preparation still notices
an incomplete deployment. Every other request is served as a static file and
does not run the Worker.

Rejected alternatives:

- **Make the app accept extensionless paths.** That would change routing, the
  offline manifest and installed caches to fit one host, and would need a
  versioned update for prepared devices. The app's behavior is correct for
  its own servers.
- **Other `html_handling` modes.** Each one redirects `.html` paths.
- **A `_redirects` rewrite in `dist/`.** The offline manifest includes every
  emitted file, so the rules file would itself become an offline asset.
- **`not_found_handling: "single-page-application"`.** It serves the
  bookshelf in place of any missing file, which would hide a broken
  deployment from offline preparation.

## Consequences

- `tests/unit/app-hosting.test.ts` runs the real `wrangler.jsonc` under
  Miniflare. Without `html_handling: "none"` it fails on the exact paths and
  on `/`, as the deployed site did.
- Deploy with `npm run build`, then `npx wrangler deploy` from the
  repository root. `v0.1.1` is `v0.1.0` with this config and no change to
  the built app. Tags before it have no `wrangler.jsonc` and must not be
  deployed to Cloudflare as they are.
- The compatibility date stays at or before 2026-07-15, the newest that
  `v0.1.1`'s pinned Wrangler 4.110 can run locally. Static files do not
  depend on it.
- Requests to `/` run the Worker, which counts toward the Workers Free plan's
  daily request allowance. Static files do not.
- Deploying to Cloudflare moves the app to a new origin. Books stay in the
  browser for the origin they were written on (see
  [development notes](../development.md#offline-development-and-deployment)).
