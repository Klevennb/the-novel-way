# Keep a rolling restore point history and make permanent removal explicit

Accepted December 11, 2026 for ticket 26. Book schema 12, backup format 5
and JSON transfer format 4. Database version 6, document version 1 and
word-count version 1 are unchanged.

**Restore points are recovery records with a reason.** Ticket 06 already
kept immutable `recovery` records `{ id, createdAt, saved }`. A record now
has an optional `reason`: `automatic`, `pre-restore`, `pre-replacement`,
`pre-chapter-recovery` or `pre-migration`. Automatic points form the
rolling history. Every other reason is a pinned safety point. Records
written before this ticket have no reason, and all of them were safety
copies, so a missing reason means pinned. No database upgrade or rewrite is
needed, because existing rows already match.

**The plan's checkpoint policy, interpreted for a browser.** After each
committed save, `CheckpointScheduler` asks for a checkpoint at most once
every five minutes. Opening the writing page asks once too. In its own
transaction, the store adds the saved book as an automatic point when the
book changed since that book's newest automatic point and that point is at
least five minutes old. Then it expires automatic points outside the policy.
We read "every five minutes of active editing" as "at most every five
minutes, and only while saves happen". Idle time and unchanged books add
nothing. Because a checkpoint runs after the save rather than inside it, a
checkpoint failure (for example quota) never fails or rolls back the
author's save. The failure is shown, and the next interval retries. An
interrupted checkpoint aborts as a whole.

**Retention is per book and derived.** For each book, the 20 newest
automatic points are kept, plus the newest point of each of the last 30
reporting days, in the book's reporting timezone. Nothing marks a point as
"daily": the role is recomputed from timestamps, so imported history follows
the same rule. Pinned points are never expired. Checkpoints skip, and report,
rather than exceed the backup format's 254-record limit. The author removes
pinned points explicitly, one at a time, after a confirmation.

**Permanent removal of trash is explicit (a justified change).** The plan
proposed keeping deleted material for 30 days. Deleting authoring material
automatically conflicts with the first project priority, so after
maintainer review we kept the 30-day minimum but made removal a choice:
removed chapters, cards, connections, maps and branches become _eligible_
after 30 days, and only "Permanently remove expired trash" removes them.
Unused picture files follow the same rule. ADR 0009 retained trash
indefinitely; this decision supersedes only that sentence.

Purging is an ordinary fenced save. `expiredTrash` closes the eligible set
under dependencies: a card waits for connections that were removed with it,
and a branch waits for branches that were removed earlier from inside it.
`purgeTrash` also drops the notes of removed chapters and the idea-card and
mind-map links to them. The transition check re-derives the result. Any
trash entry that disappears entirely must have been eligible at commit time,
and the new book must equal `purgeTrash(current, vanished)` exactly. Without
a commit time, removal is refused as before. Activity is kept: an absent
chapter is valid only when its history ends with its removal, and progress
labels it from the captured title.

**Chapter recovery is a labeled adjustment.** Schema 12 adds the
`chapter-recovered` activity kind. Recovering a chapter restores its title,
details, document and the notes it had in the restore point. Notes added
since are kept and reconciled; they detach when their passage is gone. A
chapter whose removal was made permanent returns to its earlier position and
act. The before and after counts record the change today, never by rewriting
earlier activity. The app first checks that the recovery applies, then pins
the committed book (`pre-chapter-recovery`, compared in the pin
transaction), then saves through the session queue. If the save fails, both
the pinned point and the queued draft remain. Whole-book restore keeps the
existing staged handoff: it pins `pre-restore` and reinstates the point's
own history. Book replacement and transfer import over a book pin
`pre-replacement`. Pre-migration is reserved for ticket 27.

**Pictures are reclaimed only when proven unreachable.** Assets were already
stored once and shared by identity across datasets, restore points, trash
and stages. "Reclaim unused picture files" reads every `books` dataset,
recovery record and stage (including its baseline) in the same transaction
that deletes. It removes only unreferenced assets older than a 24-hour grace
period, because an editor may hold an unsaved reference. Any unreadable record
stops cleanup entirely. Above 80% of the reported quota, or after a quota
failure, the page offers its cleanup choices; nothing is evicted
automatically.

**Reminders record requests, not files.** The last full-backup download
request is kept per browser in local storage (`{ bookId, revision,
requestedAt }`), outside the book and its backups. Once the book has changed
since that request and a day has passed, the backup panel gently suggests a
new external backup. It never claims that a download proves a stored file,
and it explains that restore points vanish with browser data.

**Formats.** Backup format 5 holds recovery records with reasons, and may
hold `reading.json` and `print.json`. A package uses format 5 exactly when a
record has a reason; older formats must not carry reasons. Transfer format 4
does the same, and formats 1–3 still import. Manifests and transfers accept
book schemas up to 12, and schema 11 snapshots normalize to 12 in memory
without rewriting storage. An older app refuses these packages rather than
dropping reasons silently.

**Consequences.** Automatic points cost storage: up to about 50 full book
snapshots per book. Restore points stay local and are lost with browser
data, so the page keeps saying so. Permanent removal now exists, and the
re-derivation check is its safeguard. Earlier restore points and downloaded
backups still contain removed material until they too are removed.
