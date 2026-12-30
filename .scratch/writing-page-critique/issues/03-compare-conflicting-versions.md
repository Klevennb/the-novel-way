# 03 — Compare conflicting versions

**What to build:** When two tabs conflict, the author sees two three-line boxes with no differences marked. Make the comparison readable and give a way to keep their draft without a data file. (F17)

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Completed:** 2026-12-30

- [x] Show both versions large enough to read a paragraph, with added and removed text marked in a way that does not rely on color alone.
- [x] Add "Copy my draft" that puts this tab's text on the clipboard.
- [x] Keep both versions intact; nothing in the comparison changes stored data.
- [x] Unit tests cover the text difference on paragraphs, emphasis and an empty side. A browser test covers a two-tab conflict, the marked differences and Copy my draft.
