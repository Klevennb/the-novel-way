# 01 — Test the $0 pilot

**What to build:** Decide whether the pilot can run for $0 per month while protecting manuscripts, feedback and unsent drafts. Give the next implementer a reproducible test, a supported operating range and an explicit decision on hosting and backup feasibility.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Completed:** 2026-12-27

- [x] Exercise a representative path from sharing an illustrated 150,000-word manuscript through reading, answering questions and retrieving feedback. Use synthetic content, multiple versions and concurrent busy sessions. State the assumptions used to model 25 authors and about 500 readers.
- [x] Evaluate the proposed Cloudflare Pages, Workers, D1 and KV setup against dated, first-party free-tier terms. Measure stored bytes, request and read/write volume, processing time and peak usage, including pictures, repeat visits and synchronization. Distinguish measured results from projections and name the limiting resource.
- [x] Demonstrate that exhausted limits cannot incur paid overages. Simulate rejected uploads, reads and submissions. Verify private data stays protected, partial rounds stay unpublished and drafts survive with a visible retry path. Check that protected requests cannot bypass access checks through caches or logs.
- [x] Round-trip a representative complete round with versions, pictures, questions and feedback through a bounded full-backup experiment. Verify older supported books still restore. Record capacity and failure cases, including what happens when an archive would exceed the limits.
- [x] Record the evidence, reproducible checks, operating limits and decision in an architectural decision record. If feasibility is unproven, identify exactly what must change before hosted work proceeds. Keep local writing independent of the proposed service.

## Comments

2026-12-27 (agent): Implemented on `feat/beta-01-free-pilot`. See
[ADR 0044](../../../docs/adr/0044-free-tier-pilot.md) and the
[experiment notes](../../../docs/experiments/beta-pilot.md). The prototype
and harness are in `experiments/beta-pilot/`, outside the app. Runs:

- Locally under Miniflare.
- On a separate Cloudflare Free account.
- An exhaustion drill on December 27, 2026. KV writes were refused
  promptly and D1 reads about 25 minutes late. D1 writes, requests and the
  10 ms CPU limit were never enforced.

Decision: feasible at $0 only with self-enforced budgets (ticket 27), an
account with no payment method, and a backup format change before ticket 23.

The account owner confirmed that the pilot account has no billing set up,
so the ADR is accepted. The deployment was redeployed with the burn routes
off (version 05bcd43b).

Limitation: the retry after the reset was not run on the deployment,
because the first drill saved no round. The retry is proven locally, and the
reworked drill saves its round so that a future drill can retry remotely.
