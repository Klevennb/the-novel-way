# 03 — Activate sharing and recover a book

**What to build:** Let an invited author enable sharing in one browser and recover control of a specific book from another device. Ordinary authoring and reading continue without activation.

**Blocked by:** 01 — Test the $0 pilot

**Status:** ready-for-agent

- [ ] Start hosted work only if ticket 01 establishes a viable $0 plan. Provide a command-line way to issue a one-time activation code. Redeem it once, even with competing requests. Explain invalid, spent and unavailable cases without revealing credentials.
- [ ] Allow one activated installation to enable sharing for multiple books. Generate a separate downloadable recovery key only as each book is enabled. Explain safe storage and the difference between installation activation and book recovery.
- [ ] On a fresh browser, use the key to regain control of only its matching book and existing rounds. Require separate activation to enable new books. Importing a book or knowing its title, local entry or portable identity grants no online rights.
- [ ] Enforce permissions on the service over encrypted connections with private storage. Keep codes, keys, invitation secrets, manuscript and feedback out of logs. Exclude credentials from ordinary full backups and all book transfers. Disclose privileged administrator access before online use.
- [ ] Verify issuance, concurrent redemption, independent copies, invalid and wrong-book keys, cross-browser recovery and interrupted requests. With no service or activation, test offline writing, personal reading, PDF export, backup and book transfer without prompts.
