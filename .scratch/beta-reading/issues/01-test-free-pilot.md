# 01 — Test the $0 pilot

**What to build:** Decide whether the pilot can run for $0 per month while protecting manuscripts, feedback and unsent drafts. Give the next implementer a reproducible test, a supported operating range and an explicit decision on hosting and backup feasibility.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Exercise a representative path from sharing an illustrated 150,000-word manuscript through reading, answering questions and retrieving feedback. Use synthetic content, multiple versions and concurrent busy sessions. State the assumptions used to model 25 authors and about 500 readers.
- [ ] Evaluate the proposed Cloudflare Pages, Workers, D1 and KV setup against dated, first-party free-tier terms. Measure stored bytes, request and read/write volume, processing time and peak usage, including pictures, repeat visits and synchronization. Distinguish measured results from projections and name the limiting resource.
- [ ] Demonstrate that exhausted limits cannot incur paid overages. Simulate rejected uploads, reads and submissions. Verify private data stays protected, partial rounds stay unpublished and drafts survive with a visible retry path. Check that protected requests cannot bypass access checks through caches or logs.
- [ ] Round-trip a representative complete round with versions, pictures, questions and feedback through a bounded full-backup experiment. Verify older supported books still restore. Record capacity and failure cases, including what happens when an archive would exceed the limits.
- [ ] Record the evidence, reproducible checks, operating limits and decision in an architectural decision record. If feasibility is unproven, identify exactly what must change before hosted work proceeds. Keep local writing independent of the proposed service.
