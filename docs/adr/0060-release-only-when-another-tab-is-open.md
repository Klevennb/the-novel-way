# Release editing control only when another tab is open

Accepted December 31, 2026 for writing-page ticket 12. This amends
[ADR 0053](0053-editing-control-follows-the-page.md).

The writing page always offered **Release editing control**, even with
one tab open, where it does nothing useful: no other tab is waiting to
write. The takeover dialog spoke of owners, revisions and explicit
recovery.

## Decision

- Each writing page also holds a Web Lock named after its book and its own
  owner ID (`the-novel-way:book-page:<entry>:<owner>`), for as long as the
  page exists. ADR 0053's owner lock cannot say which book a page has open,
  so it cannot answer this question.
- A page lists the held locks (`navigator.locks.query()`) and looks for
  another page of the same book. It checks when it opens and on every
  refresh of editing control, which runs at least every two seconds.
- The editing tab shows **Release editing control** only while another
  tab has the book open. A read-only tab never shows it.
- When the answer is unknown (no Web Locks, or the query fails, which is
  logged), the button is shown, as before.
- The **Bookshelf** link still hands control back before leaving, so the
  book can be moved to Trash.
- The takeover dialog asks **Write in this tab?** and says the other tab
  will become read-only and keep anything it has not saved. Its button is
  **Write in this tab**.

The lock only informs what the page offers. Claims stay fenced by owner,
generation and revision, as in ADR 0004 and ADR 0053.

## Consequences

- A tab that opens the book shows up in the editing tab within about two
  seconds, and disappears as quickly when it closes.
- A tab still running an older version holds no book lock, so the editing
  tab may hide Release while it is open. That tab can still take control
  with **Take editing control**.
- `tests/browser/tab-control.spec.ts` covers one tab (including the
  Bookshelf link's release and moving the book to Trash), two tabs, and
  the dialog's wording. `tests/unit/owner-presence.test.ts` covers the
  workspace's tab state.
