# 05 — Reader navigation

**What to build:** Follow a footnote or citation in the scrolling reader view and return to the exact marker that opened it.

**Blocked by:** 03 — Citation references in chapters, 04 — Marker styles and automatic ordering

**Status:** ready-for-agent

- [ ] Show the same ordered markers and style as the editor. Expose only reader-facing footnotes and cited source details. Private notes and unused citations remain absent.
- [ ] Activate a marker by pointer or keyboard to read its corresponding content. Keep long text and URLs readable on narrow screens and show saved details offline without fetching external pages.
- [ ] Provide a clearly labeled return action that restores scroll position and focus to the originating occurrence, even for repeated citations. Preserve the manuscript reading position when inspecting a reference.
- [ ] Respect the active library entry and read-only access. If a saved revision removes the open marker, show a clear notice and return to a surviving reading position without opening a different reference.
- [ ] Test the reader projection for privacy and automate keyboard and pointer round trips for both marker styles, repeated references, offline reading and a removed marker.
