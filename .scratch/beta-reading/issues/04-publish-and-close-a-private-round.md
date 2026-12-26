# 04 — Publish and close a private round

**What to build:** Let the author confirm and publish a private, read-only shared version and manage several independent beta reading rounds for the same book. Closing one round cuts off reader access while keeping the record for the author.

**Blocked by:** 02 — Preview a round locally, 03 — Activate sharing and recover a book

**Status:** ready-for-agent

- [ ] Use the Beta Reading dashboard to name and distinguish simultaneous rounds, their versions and audiences. Start private with PDFs disabled. Show the exact selected copy, recipients and permissions for explicit confirmation before uploading.
- [ ] Publish only the confirmed reader-facing selection and its referenced assets. If the local selection changes after preview, never substitute unreviewed content. Later writing, reordering, removal and picture edits leave published content unchanged.
- [ ] Keep the first version available to its authorized author after reload and key recovery. Require server-side permission checks on every operation, including asset reads. Prevent cross-round leakage and public caching. A failed or repeated upload cannot expose a partial copy or duplicate a round.
- [ ] Make manual closure explicit. Explain that all reader access, including withdrawal, ends on closure. Refuse further reader requests at the service and keep the author’s online record available. Closing a round leaves other rounds and the local book unchanged.
- [ ] Test the complete preview-to-publish journey, cancellation, stale previews, interrupted uploads, isolation across books and rounds, frozen pictures, unauthorized retrieval and closure while another request is in flight.
