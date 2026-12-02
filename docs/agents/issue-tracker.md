# Issue tracker: Local Markdown

Issues and specs live as Markdown files in this repository.

## Conventions

- One feature per directory: `.scratch/<feature-slug>/`.
- Specs live at `.scratch/<feature-slug>/spec.md`.
- Implementation tickets live at
  `.scratch/<feature-slug>/issues/<NN>-<slug>.md`.
- Write one file per ticket, numbered from `01` in dependency order.
- Record triage state as `**Status:** <role>` near the top.
  Use the roles in `triage-labels.md`.
- Record dependencies as `**Blocked by:**` followed by ticket
  numbers and titles, or `None (can start immediately)`.
- Express acceptance criteria as checkboxes.
- Append discussion under a `## Comments` heading.
- Mark completed tickets with `**Completed:** YYYY-MM-DD`.
  Completion is separate from triage status.
- Work on tickets whose blockers are all marked completed.

## Publishing and fetching

When a skill says to publish to the issue tracker, create the
appropriate local file. When it says to fetch a ticket, read that
file and its comments.

Resolve ticket numbers within their feature directory. If the
feature is ambiguous, ask for its name or the ticket path.
