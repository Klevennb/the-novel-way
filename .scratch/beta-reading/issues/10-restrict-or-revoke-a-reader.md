# 10 — Restrict or revoke a reader

**What to build:** Let the author make a reader read-only or revoke access to a round. Explain the practical limits of each action to both parties.

**Blocked by:** 09 — Send and withdraw private feedback

**Status:** ready-for-agent

- [ ] Show the affected reader, round and consequences before confirmation. Reading-only access permits reading but blocks new contributions. Respect the withdrawal rights of an admitted reader while the round is active.
- [ ] Enforce revocation on the service for subsequent reads, pictures, downloads and writes. A stale session, another device using the same identity or reconnecting with a draft cannot bypass the new permission. Preserve unsent work without sending it.
- [ ] Distinguish access changes from withdrawing or hiding contributions. Keep existing feedback subject to its visibility rules. Explain that saved files and screenshots cannot be recalled.
- [ ] Warn that an open general link can admit a removed reader under a new identity. When general invitations are available, point the author to approval and link replacement.
- [ ] Test read-only and revoked states with previously active sessions, an in-flight submission, offline return and an unaffected reader in another round. Verify failure leaves the last confirmed permission visible.
