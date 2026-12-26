# 27 — Operate the pilot within limits

**What to build:** Give pilot operators command-line controls to monitor usage, enforce the $0 budget and restrict service while preserving author recovery and archival.

**Blocked by:** 05 — Read through a personal link

**Status:** ready-for-agent

- [ ] Report usage against measured free allowances for storage, rounds, readers, upload sizes and retained versions. Keep manuscript text, feedback, invitation secrets and credentials out of diagnostics. Document how to issue activation codes and operate the controls.
- [ ] Warn authors before reaching limits. Enforce limits on the service, including concurrent requests. Allow per-author exceptions only within the overall free allowance. Refuse unsafe operations before paid usage or partial publication and preserve drafts for retry.
- [ ] Distinguish Revoke sharing from Suspend service. Revocation prevents new rounds and updates while existing reviews can finish. Suspension also stops reader access immediately, including subsequent protected asset requests.
- [ ] Keep author recovery and the ability to retrieve and archive existing rounds available under both restrictions. Leave local writing, reading, export, backup and transfer independent of service health and operator settings.
- [ ] Test warnings and hard limits with controlled counters, concurrent final allocations, approved and refused exceptions, both restrictions, previously open sessions and recovery during suspension. Verify the operator can reproduce results and identify capacity pressure without inspecting private content.
