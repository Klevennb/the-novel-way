# Starting templates and book metadata

The single-book restriction was superseded by [ADR 0027](0027-local-library-entries.md)
and [ADR 0031](0031-additive-creation.md). Setup now adds a library entry.

Accepted December 4, 2026. Book schema 3 adds optional-author text (`author`, empty
when omitted), ordered `remainingChapters`, one-level `groups` with stable IDs and
chapter membership, and a nullable `goal` containing a positive whole `target`
and inclusive ISO calendar `start`/`end` dates. The existing `chapter` is the first
chapter; `orderedChapters` is the public ordering query. This retains the original
first-chapter contract without duplicating manuscript content. Chapter ordering,
removal, and recovery commands remain ticket 10. No structure mutation is allowed
through the writing repository yet.

Strict schema-1/2 snapshots normalize in memory to schema 3 with an empty author,
remaining chapter list, groups and no goal. Original bytes stay untouched until
an explicit save. Database version 3 and manuscript/count versions are unchanged.
All chapter IDs, group memberships, note owners, and each chapter's independent
activity/count chain are validated. Unsupported content in any chapter blocks
editing without removing it. Backups declare schema 3 and normalize retained
legacy snapshots independently. Pictures in any chapter are rejected until the
production asset store exists.

Creation constructs one immutable snapshot with exactly 1, 6, or 9 empty chapters,
original editable chapter-note guidance, three act groups only for the three-act
template, and an optional goal. One IndexedDB transaction commits the snapshot,
active pointer and editing ownership. A failure aborts all of them. Racing or
repeated submissions cannot replace an active book or add a second book. Existing
books open directly; starting another book uses ticket 14's verified
external-backup workflow ([ADR 0013](0013-verified-book-replacement.md)).

Metadata and any selected chapter use the existing fenced save queue. Selection
is local presentation state and never swaps canonical chapter identities.
Guidance uses ordinary private notes, excluded from word counts and manuscript
projections. All chapters are included in the explicit manuscript projection.
Raw metadata drafts participate in navigation/backup guards and recovery downloads.
Rejected prose commands retain their original book ID, chapter ID and text in
`unprocessedBookId`, `unprocessedChapterId` and `unprocessedText`. Chapter selection
is blocked while unprocessed input needs recovery. Rendering, retry and command
submission refuse to retarget a raw draft after another tab replaces its book or
chapter; the original context stays available in recovery downloads.
The optional goal is stored, displayed and preserved; adaptive calculations are
ticket 21. Goal-free books retain normal activity recording.

Incomplete onboarding fields are kept in versioned session storage, through an
injected adapter, so the same tab can resume after reload without creating a
partial book. This is temporary setup, not a book backup or a cross-device draft.
If session storage fails, the form retains its live fields and explains that the
tab must remain open. Creation clears the temporary draft. No new database stores
or destructive migration are needed. JSON transfer remains ticket 15.
