# Domain docs

This repository uses a single-context layout:

- `GLOSSARY.md` at the repository root defines domain vocabulary.
- `docs/adr/` holds architectural decision records.

## Before exploring

Read the glossary and any ADRs relevant to the work. If either
does not exist, continue without creating placeholder documents.

## Use the glossary's vocabulary

Use canonical terms in tickets, proposals, code, and tests.
Respect explicitly discouraged synonyms.

When a needed concept is missing, check whether an existing term
covers it. Flag genuine gaps for domain-modeling work.

## Respect architectural decisions

Surface any conflict with an existing ADR explicitly, naming the
decision and explaining why reconsideration may be needed.
Distinguish proposed decisions from accepted ones.
