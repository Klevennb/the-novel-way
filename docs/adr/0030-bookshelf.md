# Open books from the local bookshelf

Accepted December 18, 2026 for bookshelf ticket 04. This supersedes the
omitted-selection fallback in ADR 0029. Book pages require an entry ID.
First-book setup has its own explicit empty destination shared by the page's
repositories. Only a committed creation or activation can bind it. A competing
creation cannot turn setup into editing or restoration over an existing book.

The shelf reads library metadata. An older entry without a usable summary
can rebuild it from its own associated head inside a transaction. This does
not upgrade stored content or infer an edit date. Unreadable records remain
available for recovery. Opening a workspace records lastOpenedAt separately
on its library row, without changing the summary, revision or control.
These optional fields need no store, index or portable format change.
