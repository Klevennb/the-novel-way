# Derive progress from the saved manuscript and dated activity

Accepted December 10, 2026 for ticket 20. Book schema 8, database version 6,
count algorithm 1, backup and transfer formats are unchanged.

`progressSummary` projects the validated saved book into manuscript/chapter
counts and dated growth. It uses the manuscript counter for prose, headings,
quotations and captions. Book/chapter titles, notes, alt text, placeholders
and brainstorming are excluded. Status and optional chapter targets are
reported independently of length.

Daily text changes sum `after - before` for writing operations, including
legacy operations without a kind. Structural removal/restoration adjustments
are a separate column; daily net growth is their sum with text changes.
Per-date/per-chapter/per-kind rows retain the latest title recorded in that
group, falling back to the retained chapter title for older activity. Stable
chapter IDs keep identically named chapters separate. Trashed chapters remain
in history but do not contribute to current manuscript words. Zero-delta
formatting operations do not create a writing-history date. Actual text
changes, including paste and undo/redo, retain their existing edit-time dates.
Moving text between chapters cancels at book level when its per-chapter
changes are summed; no gross words-added metric is introduced.

The report trusts validated operation dates, rather than re-dating history
when saves finish or the operating-system timezone changes. Only today's
label is calculated from the injected clock in the book's fixed reporting
timezone. Existing fenced saves already preserve ordered operations across
midnight and make retries idempotent. Whole-book backup/transfer restoration
reinstates those operations without creating new writing. The report stores
no counters or derived history, so there is nothing new to migrate or merge.

`/progress.html` loads read-only through the book boundary and never claims
editing control. Polling and notifications follow saved changes; content is
part of the display signature because a restored snapshot can reuse an old
revision. A failed refresh labels figures as last-known saved writing.
No-book, recovery, empty manuscript, empty history and no-goal states remain
useful. The chart shows the latest 30 dates with recorded activity, with a
visible zero baseline, signed values and negative bars. Equivalent tables
retain all dates and chapter activity; table scroll regions are keyboard
reachable. Goal calculations and print page counts belong to tickets 21 and 22.

Earlier chapter-version recovery and its current-day recovery adjustment
belong to ticket 26, as explicitly confirmed by the author. Ticket 20 reports the currently supported writing,
chapter-removed and chapter-restored history; it does not introduce a restore
workflow or reinterpret restored words as new drafting. Ticket 26 must extend
the activity kind, validation and report labels together when that operation
is introduced.

The writing page's existing navigation guard covers the new link. New route,
script and style assets enter the existing hashed offline build manifest.
