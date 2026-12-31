# Editing control ends when its page is gone

Accepted December 30, 2026 after the writing page critique. This amends
[ADR 0004](0004-fenced-editing-control.md).

ADR 0004 kept ownership until a page released it, and released it on
`pagehide`. Browsers rarely let that write finish while a page closes, so the
`control` record kept naming a page that no longer existed. Closing the tab,
reloading or navigating away left the book read-only on the next visit (16
of 16 reopens in Chromium and Firefox), and the bookshelf refused to move it
to Trash. Only the in-app Bookshelf link, which releases before leaving,
avoided this.

## The browser says when a page is gone

Each writing page holds a Web Lock named after its random owner ID for as
long as it exists (`platform/browser/owner-presence.ts`). It takes the lock
before it can record itself as owner. The browser releases the lock when the
page closes, crashes, reloads or navigates away. A page that can obtain the
lock for the recorded owner knows that page is gone; it lets go at once.

This is not the timer ADR 0004 rejected. A suspended or throttled tab still
exists and still holds its lock, so it is never presumed gone. A page kept
in the back-forward cache still exists too; it keeps control until it is
discarded.

## Who claims, and how it stays fenced

- **Opening a book** claims control when none is recorded or the recorded
  page is gone. It waits up to one second for the lock, because a reload
  starts the new page a moment before the old one is fully released.
- **A read-only page** takes over on its next refresh (at most two seconds
  by polling) when the owning page is gone, but only if it has nothing
  unsaved and no conflict. Control that was handed back on purpose, by
  Release editing control or the Bookshelf link, stays free: the author
  may be about to move the book to Trash, which an adopting reader would
  block. Readers take it with Take editing control, as before.
- **Moving to Trash and permanent removal** treat a gone owner as released.

Presence is read outside the transaction, since a lock query cannot run
inside one. Every claim still compares the observed owner, generation and
revision in its transaction, and Trash honours a gone owner only if control
is unchanged since the check (`releaseVanishedOwner`). Two pages racing to
take over end with one owner; the other stays read-only without an error.

Explicit takeover remains. Without Web Locks a recorded owner is never
presumed gone, which is ADR 0004's behaviour.

## Consequences

A tab still running an older version of the app holds no lock, so a new tab
would treat it as gone and take control. The old tab's next save is refused
by the generation check and its draft kept for recovery, as with any
takeover. This lasts only until old tabs are reloaded.

[ADR 0060](0060-release-only-when-another-tab-is-open.md) adds a second lock
per page, named after its book, so the editing tab offers Release editing
control only while another tab has the book open.
