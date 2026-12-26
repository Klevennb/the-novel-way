# 24 — Optionally protect a recovery key in a backup

**What to build:** Let an author optionally put a password-encrypted copy of the book recovery key in a full backup. A missing or forgotten password never prevents restoring other book data.

**Blocked by:** 03 — Activate sharing and recover a book

**Status:** ready-for-agent

- [ ] Exclude keys by default. Offer explicit inclusion only for a book with a recovery key. Explain that the password protects only that key and that ordinary book contents and downloaded feedback remain readable.
- [ ] Use established, reviewed password-based encryption with authenticated decryption and a versioned, validated envelope. Keep the password, plaintext key, activation credentials and active invitation links out of saved files and logs. Book transfers never carry a key.
- [ ] Let an author skip unlocking, retry a wrong password or use the recovered key for that book alone. Keep key recovery separate from normal restoration and never treat the portable book identity as proof of authority.
- [ ] Extend the supported full-backup format without invalidating older packages. Verify writing, pictures, private notes and any downloaded feedback remain restorable without the password. Handle failed key recovery explicitly without silently replacing a working credential.
- [ ] Test default exclusion, opt-in round trip on a fresh browser, wrong and omitted passwords, rejected invalid key material, wrong-book use and older backups. Inspect decoded backup and transfer contents for credential leaks.
