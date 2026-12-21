# Add a validated snapshot in one transaction

Accepted December 20, 2026 for bookshelf ticket 07.

The bookshelf uses the existing bounded backup decoder. Preview never claims
editing control. The browser checks portable identity again during addition
and allocates copy titles under the same lock as publication.

Unlike replacement, addition has no previous head to preserve. Stage the
validated snapshot in memory and write assets, history, settings, ownership,
head and summary in one IndexedDB transaction. A failed activation rolls back
all rows. Retry from the unchanged file after interruption. This avoids leaving
an unowned stage that could later be mistaken for another book's recovery.
Existing restore candidates and replacement checks remain separate.

Immutable picture reuse requires matching stored bytes as well as recorded
hashes. Multiple copies can share those bytes without sharing editable state.
