# Keep a day's writing suggestion stable across saves and reopening

Accepted December 10, 2026 for ticket 21.

Integration update: main independently used schema 9 for the idea board
([ADR 0021](0021-idea-board-in-book-snapshot.md)). The merged contract is
**schema 10**, containing both the board and optional goal baseline. Loading
accepts each strict earlier schema-9 shape: goal-only books gain an empty board;
board-only books retain the entire board. Existing baselines are retained, never
recomputed during migration. Schema 10 requires a board and validates any
baseline. Backups and transfers export 10 and admit 8 and both earlier 9 shapes.
No records are rewritten on load, and the database version stays 6. This
supersedes the original version numbers described below. This ADR was renumbered
to avoid colliding with main's ADR 0020 for print page counts.

The book feature owns goal validation, commands and pure calendar calculations.
The progress page consumes this public contract and remains read-only. Goal
changes use the existing ownership-fenced save queue, so failed writes retain
the proposed goal and baseline in the live book and recovery download.

At the opening of an eligible reporting day, the suggestion is the ceiling of
nonnegative remaining manuscript words divided by inclusive remaining calendar
days. The opening manuscript count is reconstructed from current words minus
that day's recorded net changes, including structural adjustments. Thus writing,
deletion, chapter removal/restoration, repeated loads and two viewing tabs use
the same suggestion without a daily background write. Calendar arithmetic uses
ISO dates rather than local elapsed hours, so DST cannot shorten a goal day.

An explicit goal save recalculates using the current manuscript count, even if
the target and dates have not changed. Book schema 9 adds an optional
`goalBaseline: { date, words }` recording that edit's reporting date and manuscript
count. Only that date uses it; later days use their reconstructed opening count.
Removing the goal also removes the baseline. Neither action creates writing
activity or changes chapter targets/statuses. Completion reflects current words;
deleting below the goal makes it active again with the same day's suggestion.

Schema 1–8 books normalize in memory to schema 9 without rewriting their input;
no baseline is invented. The next explicit save uses schema 9. Unknown data and
malformed baselines enter the existing recovery state. No database migration,
new store or destructive rewrite is needed (database version remains 6).
Full backups admit schema 9, and JSON transfers export schema 9 while accepting
schema 8. Package format versions remain unchanged: the schema field describes
the changed book contract. Active and retained books preserve the baseline.
Earlier application versions refuse schema 9 rather than discard this state.

The writing page offers create/edit/remove controls, pending-draft navigation
guards and raw draft recovery. Drafts retain their original book identity.
The writing and progress pages show upcoming, active, complete, overdue and
no-goal states. The progress page links to the writing controls to revise dates;
it does not take editing control itself. Both pages refresh through existing
clock-injected polling/observation, including crossing reporting midnight.
