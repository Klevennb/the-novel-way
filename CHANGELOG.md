# The Novel Way releases

## v0.1.1 — December 28, 2026

This release hosts v0.1.0 on Cloudflare. The app itself is unchanged.

- Fixed: on Cloudflare Workers, **Start New Novel** returned straight to the
  bookshelf, and offline preparation always reported "Offline preparation is
  incomplete". Cloudflare's default settings redirected `/setup.html` to
  `/setup`, and the app needs every page at its exact path. The new
  `wrangler.jsonc` and `hosting/worker.ts` serve files at their exact paths.
  See the [app hosting decision](docs/adr/0048-app-hosting.md).
- Deploy with `npm ci`, `npm run build` and `npx wrangler deploy`. Do not
  deploy v0.1.0 to Cloudflare: it has no hosting config.
- Wrangler 4.172.1 is now a pinned development dependency, as on `main`,
  for deploying and for the hosting test. It is not part of the built app.
- The built app is unchanged from v0.1.0. `dist/offline-worker.js` keeps the
  verified manifest version listed below, and the v0.1.0 verification and
  limits still apply.

## v0.1.0 — December 26, 2026

This is the stable development baseline for the local-first browser app
before work on beta reading. It preserves the application verified at
`c6ad4a4`. The release commit updates version metadata and documentation.

- Create and search a local library of novels with independent editing
  control, covers, settings, recovery history and Trash.
- Write formatted chapters, add pictures and private notes, plan with
  idea cards and mind maps, and track daily progress toward a goal.
- Read scrolling chapters or fixed pages and export the same pages as a
  PDF, including footnotes and cited sources.
- Work offline after preparation, download full backups and transfer books
  without picture files. Compatible updates accept all supported chapter
  formats, including ordinary prose and footnotes.

### Verification and limits

The [verification report](docs/reviews/bookshelf-release.md) records 616
unit tests, 619 development browser cases across separate runs and 72
production offline cases. The [storage contracts](docs/data-model.md)
are unchanged by this release commit.

Public release sign-off remains open. A separate Playwright Firefox
diagnostic crashed when locating chapter notes by label after JSON import.
Keyboard navigation worked. The result in stock Firefox with a screen
reader remains unknown. Exported PDFs are untagged.

### Rebuild or compare

From a clone with the tag, build a separate checkout to keep ongoing work
intact. The verification environment used Node.js 22.16.0 and npm 11.5.2.

```sh
git worktree add --detach ../the-novel-way-v0.1.0 v0.1.0
cd ../the-novel-way-v0.1.0
npm ci
npm run build
```

The production files are in `dist/`. The verified offline manifest version
in `dist/offline-worker.js` is
`64758592dd6c946869b125cbdd6c9b8f9c642fa15e612417f048952d8e43cc57`.
Use `git diff v0.1.0...HEAD` to review later changes.

A Git tag preserves software only. Keep a full book backup outside the
browser before switching builds. Test older builds in an isolated browser
profile, since a newer app may have saved data an older build cannot read.
