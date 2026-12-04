# Save private chapter notes with the writing snapshot

Accepted for ticket 08. Book schema version 2 adds `notes`, a validated array of
`{ id, chapterId, title, body, anchor: { kind: "chapter" } }`. An empty title is
optional; title and body are plain text. Note identities are unique within the
book, and every owner must match the supported chapter. Passage and picture
anchors remain ticket 12/13; experimental manuscript notes remain separate.

Strict validation accepts version-one books only in their original shape and
projects them to version two with empty notes. It does not rewrite storage when
opening or claiming editing control. The next explicit save commits the new
schema with the existing revision/ownership checks. Database version 3 and the
canonical manuscript/count versions are unchanged. Malformed notes, unknown
anchors, future versions, and orphan owners enter recovery instead of being
stripped or defaulted. This is an additive in-memory migration, with no
destructive database migration or content removal.

Note commands use the existing serialized writing-session queue. Every snapshot
contains both prose and notes, so late saves cannot replace newer note drafts.
A note-only commit retains the exact manuscript and activity ledger; prose
changes still require the existing append-only activity rule. Creation, edits,
removal, failure/retry, secondary tabs, and takeover share the same save state,
revision fence, navigation protection, and recovery download. Removed notes can
be undone during the current session and remain in that session's recovery
download; persistent trash/retention is later work. Full backups preserve the
current notes and retained snapshots, rather than transient UI undo history.

The notes presentation receives commands/state through injected ports and never
accesses browser storage. It sits beside prose on wide screens and below it on
narrow screens. Native inputs/select/buttons provide keyboard controls, labels,
focus after creation/removal, an empty state, and live save/failure messages.
All displayed author text uses values or text content, never interpolated HTML.
Rejected application commands retain raw title/body/identity/context separately
from the accepted book snapshot. Refresh cannot overwrite that buffer. Raw
notes participate in navigation/backup guards and `unprocessedNotes` recovery
downloads, with an explicit failure indicator until accepted or recovered.

`manuscriptProjection` explicitly selects book title and chapter
identity/title/document, cloning canonical content and excluding all authoring
fields. Word counts continue to consume only the canonical chapter document.
Privacy tests pass that projection into the actual PDF renderer and inspect
text and metadata. Reader/print UI remains the responsibility of later tickets.

ZIP backup format version 1 remains the container format. New manifests declare
book schema version 2, so older applications reject them safely. The decoder
accepts version-one manifests/books and migrates their validated content in
memory; the manifest's declared schema must match its active book. Every
retained snapshot is independently validated and normalized. Hash validation,
staged replacement, safety copies, and ownership fencing remain unchanged.
Restore baseline checks compare validated canonical representations on both
sides, so untouched version-one books and older staged baselines remain usable
without an intervening writing save. Validation completes before migration;
invalid legacy metadata retains its original recovery payload.
JSON transfer is not implemented yet. Cross-browser backup, recovery, cold
offline note editing/reopening, and offline backup/restore journeys now include
notes; the complete-build offline manifest includes their code automatically.
