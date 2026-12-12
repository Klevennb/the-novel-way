# Share one frozen session snapshot between readers

Accepted December 11, 2026 for ticket 28.

**Context.** Release measurements typed into a stored 50,000-word book while
another tab generated its PDF. Over 131 keys, the median key-to-frame latency
was 2.2 seconds (150,000 words: 7.0 seconds). Without the print tab, 40 keys
still had a 1.4-second median, so pagination was not the cause. Profiling showed
`WritingSession.state` taking most of the main thread. Each read made a full
`structuredClone` of the book, including its activity history. The writing
views read it for access, conflict, status or the book ID dozens of times per
published change. A smaller cost came from constructing one
`Intl.DateTimeFormat` per activity entry whenever a book was validated.

**Decision.** `state` returns one deeply frozen copy of the current state and
shares it with every reader until the session publishes a new state. The
session keeps its own unfrozen current state and replaces it, never mutating it
in place, so a shared snapshot can never be stale within one published
revision. Readers still cannot change the session. A mutation now throws a
`TypeError` (modules are strict) instead of silently changing a private copy,
so a misuse fails loudly in tests. `reportingDate` reuses one formatter per
time zone, and the validator remembers accepted zones. Invalid zones still
throw or fail validation, because a formatter that fails construction is never
cached.

**Alternatives.** Typing every view against a deep read-only book would push
`Readonly` through many feature signatures for no behavioral gain. Exposing
the live state without copying or freezing would let any view corrupt unsaved
work. Adding cheap scalar getters alone would leave the full-book renders
copying on every change.

**Consequences.** One copy and freeze per published change replaces one copy
per read. Measured p95 latency is now 16–19 ms in Chromium and Firefox for
both fixtures, with pagination running in another tab. The unit suite pins
both the sharing and the freezing. Callers that need to modify book data,
including tests building corrupted fixtures, must `structuredClone` it first.
