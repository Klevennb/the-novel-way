# 16 — Offer standard PDFs

**What to build:** Let the author enable standard PDFs for a round. Readers can switch between scrolling and fixed pages or download exactly the pages they viewed.

**Blocked by:** 05 — Read through a personal link

**Status:** ready-for-agent

- [ ] Keep PDFs disabled by default. When disabled, offer scrolling only and refuse fixed-page and download requests. State that disabling download cannot prevent copying or screenshots.
- [ ] Generate the standard PDF solely from the authorized shared version. Include selected pictures, formatting, footnotes and cited sources without private metadata, omitted chapters or newer local edits. Render the same artifact bytes in fixed pages and download.
- [ ] Keep scrolling accessible during generation and after errors. Support keyboard page navigation and return to the reader’s place. Explain that revoked access cannot retrieve previously downloaded copies.
- [ ] Check access on retrieval and prevent reuse of another round’s artifact. Test disabled and enabled modes, identical displayed and downloaded bytes, chapter selection, PDF text and metadata privacy, permission loss, failed generation and recovery.
