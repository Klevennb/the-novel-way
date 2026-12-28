# 04 — Publish and close a private round

**What to build:** Let the author confirm and publish a private, read-only shared version and manage several independent beta reading rounds for the same book. Closing one round cuts off reader access while keeping the record for the author.

**Blocked by:** 02 — Preview a round locally, 03 — Activate sharing and recover a book

**Status:** ready-for-agent

**Completed:** 2026-12-27

- [x] Use the Beta Reading dashboard to name and distinguish simultaneous rounds, their versions and audiences. Start private with PDFs disabled. Show the exact selected copy, recipients and permissions for explicit confirmation before uploading.
- [x] Publish only the confirmed reader-facing selection and its referenced assets. If the local selection changes after preview, never substitute unreviewed content. Later writing, reordering, removal and picture edits leave published content unchanged.
- [x] Keep the first version available to its authorized author after reload and key recovery. Require server-side permission checks on every operation, including asset reads. Prevent cross-round leakage and public caching. A failed or repeated upload cannot expose a partial copy or duplicate a round.
- [x] Make manual closure explicit. Explain that all reader access, including withdrawal, ends on closure. Refuse further reader requests at the service and keep the author’s online record available. Closing a round leaves other rounds and the local book unchanged.
- [x] Test the complete preview-to-publish journey, cancellation, stale previews, interrupted uploads, isolation across books and rounds, frozen pictures, unauthorized retrieval and closure while another request is in flight.

## Comments

2026-12-27 (agent): Implemented on `feat/beta-04-publish-round`. See
[ADR 0046](../../../docs/adr/0046-publish-and-close-rounds.md).

- **Publishing:** **Review and publish…** shows the exact copy, readers and
  permissions. Publishing reloads the book first; if the copy changed, it
  shows the new copy and uploads nothing. The copy goes up as
  content-addressed parts under a round ID chosen at confirmation. The round
  opens only when every part has arrived, so a retry finishes the same round.
- **Dashboard:** **Your rounds** lists each round's state, version and
  audience. **View published copy** reads the copy back from the service,
  checked by hash and schema. **Close round…** warns before closing, and
  **Discard unfinished upload** removes an upload that never finished.
- **Service:** migration `0002_rounds.sql`; chapters in D1, pictures in a KV
  namespace (`PICTURES`), both scoped to their round.
- **Unrelated fix:** the chapter checkboxes are now wrapped in their labels,
  so the whole line is the touch target.

Verified:

- typecheck, lint, the format check, the browser profile check and the
  production build;
- 680 unit tests;
- 37 service tests (18 new);
- the full behavior browser profile: 598 of 600 passed in Chromium and
  Firefox, including the 4 new journeys in each. The 2 failures, a book
  cover journey (Chromium) and a writing tabs journey (Firefox), passed when
  their specs were rerun in both browsers;
- 74 offline production journeys.

Limitations:

- No reader routes exist yet, so "refuse reader requests after closure" is
  enforced only by round state. Ticket 05 must check `state = 'open'` on
  every reader request.
- The service was not deployed. A deployment needs a KV namespace ID in
  `service/wrangler.jsonc`.
- An unfinished upload cannot be resumed after a reload, because the page
  keeps its plan only in memory. It can only be discarded.
- The coverage profile was not run.
