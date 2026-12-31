# Connect formatted writing through the canonical boundary

Accepted for ticket 11. Replace the production textarea with the already
validated ProseMirror adapter. The application session accepts validated
canonical documents, never editor JSON or HTML. Stable block identities survive
formatting, splitting and history. The legacy plain-text API refuses formatted
chapters rather than flattening them. Pictures and placeholders remain outside
the supported production editing subset until their own ticket.

Formatting uses semantic marks and block kinds. Scene breaks insert after the
selected block so applying them cannot erase selected prose. Undo/redo history
belongs to the current editor instance; chapter changes and external committed
replacements create fresh instances. Preference or note saves do not reset it.
Each changed document enters the existing serialized, fenced save queue with
its original instant/date and before/after word counts. Formatting records zero
net growth; a preference update adds no writing activity.

[ADR 0057](0057-paste-keeps-supported-formatting.md) replaces the paste rule
below: paste now keeps supported formatting and names what it leaves out.

Paste is an admission boundary, not a best-effort HTML cleaner. Accept simple
semantic paragraphs, headings 1–3, quotations, bold, italic, line breaks and
scene breaks. Reject the whole paste for unsupported elements, attributes,
styles or nested block structures; preserve the manuscript and let the writer
explicitly choose clipboard plain text or cancel. Parse into an inert document
and construct canonical runs before inserting anything. Pasted IDs are ignored
and fresh identities assigned. Empty clipboard fallback never erases a selection.

Book schema 5 adds validated writing-only preferences. Keep them outside the
manuscript and reader/print projections. Older schema 1–4 books normalize in
memory with defaults without modifying source payloads; saves commit schema 5.
Database version 3, canonical document version 1 and backup format 1 stay the
same. Full backups and recovery preserve preferences with canonical formatting,
including retained snapshots. No dependencies or destructive migration are added.

Editor failure leaves recovery and navigation controls outside the failed
surface. Recovery retains rejected canonical content and, when needed, editor
state with target identity. Retry must apply retained content before remounting;
failed validation keeps the original draft available. A failed editor is not
re-rendered from later session updates, so remote refreshes cannot replace the
unprocessed draft. Retained content records the document it was written over;
retry refuses, keeping the draft and recovery controls, when that base changed,
editing control was lost or a conflict exists, rather than silently dropping
the draft or overwriting a newer revision. Applied drafts are autosaved like
ordinary edits. Persistence failures use
the existing retained queue and explicit retry. JSON transfer remains ticket 15.
