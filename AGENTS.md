# Engineering Standards and Agent Instructions

## 1. Project Philosophy

This application is a local-first, single-novel writing application designed around the NaNoWriMo writing experience.

Prioritize the following, in order:

1. Data integrity and preservation of user-written content.
2. Correctness and reliability.
3. Maintainability and readability.
4. Testability.
5. User experience and performance.
6. Extensibility.

Favor simple, explicit, well-tested implementations over clever or unnecessarily abstract solutions.

Do not introduce enterprise-scale infrastructure to solve small-scale problems.

## 2. Architecture

- Follow a feature-based modular monolith architecture.
- Maintain clear boundaries between presentation, application logic, domain logic, and infrastructure.
- Organize code by business capability rather than exclusively by technical file type.
- Keep business logic independent of React, UI libraries, and database implementations.
- Components must not communicate directly with the database or filesystem.
- Use repositories or equivalent persistence boundaries where appropriate.
- Avoid circular dependencies.
- Features should expose intentional public interfaces rather than importing one another's internal implementations.
- Shared modules must not depend on feature modules.
- Prefer composition over inheritance.
- Avoid premature abstraction and speculative functionality.
- Do not introduce additional architectural patterns unless they solve an identifiable problem.

## 3. File and Function Size

- Every file should have a clear, identifiable responsibility.
- Aim for 100–200 lines per source file.
- Treat 300 lines as a soft limit requiring consideration of decomposition.
- Files exceeding 500 lines require an explicit justification.
- Aim for functions under 40 lines where practical.
- Break complex components into focused components, hooks, and business logic modules.
- Avoid deeply nested conditionals; prefer guard clauses and descriptive helper functions.
- Do not create unnecessary files or abstractions simply to satisfy line limits.
- Generated files, fixtures, migrations, and static data may be exceptions.

## 4. TypeScript Standards

- Enable strict TypeScript configuration.
- Avoid `any`, unsafe type assertions, and unnecessary non-null assertions.
- Model domain entities with explicit types.
- Validate external, persisted, and imported data at system boundaries.
- Prefer discriminated unions for mutually exclusive application states.
- Use descriptive names that communicate business intent.
- Avoid magic numbers and unexplained constants.
- Make invalid states difficult to represent.
- Prefer pure functions and immutable transformations where practical.

## 5. React Standards

- Keep presentation components focused on rendering and interaction.
- Extract complex business logic into services or pure functions.
- Use custom hooks for reusable stateful behavior.
- Keep state as close as possible to where it is consumed.
- Avoid duplicating derived state.
- Avoid unnecessary useEffect hooks.
- Do not introduce global state when local or feature-level state is sufficient.
- Separate complex feature containers from reusable presentation components where beneficial.
- Profile before introducing performance optimizations.
- Design components with accessibility and keyboard navigation in mind.

## 6. Manuscript and Document Architecture

- Maintain a canonical, structured representation of manuscript content.
- Separate manuscript content from visual presentation.
- Treat the editor, reader, and export experiences as different representations of the same underlying document.
- Avoid storing rendered HTML as the sole source of truth.
- Support semantic document elements, including paragraphs, headings, images, emphasis, quotations, and scene breaks.
- Keep chapter identity independent of chapter ordering.
- Use stable identifiers for chapters and media assets.
- Derive word counts from document content using a consistent, tested implementation.
- Version the persisted document schema.
- Support document migrations without losing content.
- Ensure unsupported or unknown document elements are handled safely.
- Avoid tightly coupling the domain model to a specific rich-text editor.

## 7. Formatting

- Separate semantic formatting from visual styling.
- Centralize reusable typography and spacing rules.
- Support configurable fonts, font sizes, line heights, margins, indentation, and paragraph spacing.
- Keep writing preferences separate from manuscript export preferences.
- Do not embed unnecessary presentation-specific styles into persisted manuscript content.
- Ensure formatting changes never modify or destroy the underlying text.
- Use consistent design tokens rather than scattered hardcoded styling values.

## 8. Persistence and Data Integrity

User-written content is irreplaceable.

- Never silently discard user content.
- Implement reliable autosave with explicit save states.
- Clearly distinguish unsaved, saving, saved, and failed states.
- Prevent stale saves from overwriting newer revisions.
- Retain unsaved content when persistence fails.
- Use atomic writes or transactions where supported.
- Validate persisted data before processing it.
- Implement versioned database and document migrations.
- Create backups before destructive migrations.
- Support manuscript backup, restoration, and export.
- Make destructive actions reversible where practical.
- Store media using stable references and manage orphaned assets safely.
- Ensure the application remains functional without internet access.
- Avoid requiring third-party services for core writing functionality.

## 9. Error Handling

- Handle errors explicitly.
- Never silently swallow exceptions.
- Provide actionable, user-friendly error messages.
- Include sufficient diagnostic information in development logs.
- Do not log entire manuscript contents unnecessarily.
- Distinguish recoverable errors from unrecoverable errors.
- Use error boundaries where appropriate.
- Prevent individual feature failures from crashing the entire application.
- Ensure failed operations leave persisted data in a valid state.

## 10. Testing Strategy

Every meaningful feature must include appropriate automated tests.

### Unit Tests

Prioritize unit tests for:

- Business rules.
- Document transformations.
- Word-count calculations.
- Progress and goal calculations.
- Chapter ordering.
- Formatting transformations.
- Document validation.
- Mind map operations.
- Date and time calculations.

### Integration Tests

Test interactions between:

- Application services and persistence.
- Document serialization and deserialization.
- Autosave and revision management.
- Database migrations.
- Image storage and manuscript references.
- Editor content and reader rendering.
- Manuscript import and export.
- Backup and restoration.

### End-to-End Tests

Cover critical user journeys:

- Creating and writing a chapter.
- Closing and reopening the application without losing content.
- Reordering chapters.
- Adding and displaying images.
- Editing and reading formatted text.
- Creating and connecting brainstorming nodes.
- Tracking writing progress.
- Exporting and restoring a manuscript.
- Recovering gracefully from persistence failures.

### Testing Rules

- Target at least 80% line coverage and meaningful branch coverage for handwritten application code.
- Target at least 90% coverage for critical domain and persistence logic.
- Coverage percentages are indicators, not substitutes for meaningful assertions.
- Test observable behavior rather than implementation details.
- Avoid excessive mocking.
- Do not mock the functionality that a test is intended to verify.
- Use deterministic fixtures and controlled clocks.
- Every bug fix should include a regression test where practical.
- Do not weaken, skip, or delete tests merely to make the build pass.

## 11. Dependencies

- Prefer established, well-maintained libraries.
- Avoid dependencies for trivial functionality.
- Evaluate dependencies for maintenance, licensing, complexity, and portability.
- Isolate third-party integrations behind boundaries where replacement is reasonably foreseeable.
- Do not install redundant libraries that solve the same problem.
- Explain significant dependency additions before introducing them.

## 12. Documentation

Maintain the following documentation:

- README.md: Setup, development, build, and test instructions.
- ARCHITECTURE.md: System structure, boundaries, and dependency rules.
- AGENTS.md: Engineering standards and agent instructions.
- docs/adr/: Architectural decision records for significant decisions.
- docs/data-model.md: Persisted data structures and migration strategy.

Document why significant decisions were made, not merely what was implemented.

Keep documentation synchronized with implementation.

## 13. Agent Development Workflow

### Branches and pull requests

- Check the current branch and working tree before editing, including for documentation changes.
- Never work, commit, or push directly on `main`. If on `main`, create and switch to a descriptive task branch before making changes. Preserve any existing local work.
- Push the task branch and use a pull request to integrate changes into `main`.

Before implementing a significant feature:

1. Review the existing architecture and relevant documentation.
2. Examine existing components, services, types, and tests.
3. Identify reusable functionality.
4. Clarify ambiguous requirements that materially affect architecture or data integrity.
5. Propose a concise implementation plan.
6. Identify affected modules and required tests.

During implementation:

- Make focused, incremental changes.
- Follow established project conventions.
- Implement business rules with corresponding tests.
- Avoid unrelated refactoring.
- Preserve existing functionality.
- Do not introduce placeholder implementations into completed features.
- Do not make destructive schema changes without explaining their consequences.
- Record significant architectural decisions.

After implementation:

- Run the formatter.
- Run linting.
- Run TypeScript type checking.
- Run relevant unit and integration tests.
- Run applicable end-to-end tests.
- Run the production build.
- Inspect the changes for duplication, unnecessary complexity, and architectural violations.
- Update relevant documentation.
- Report failures, limitations, and unverified functionality explicitly.

Never claim that a test, command, or build passed unless it was actually executed successfully.

## 14. Definition of Done

A feature is complete only when:

- Acceptance criteria are satisfied.
- Appropriate tests exist and pass.
- Existing functionality remains intact.
- Type checking and linting pass.
- The production build succeeds.
- Error and empty states are handled.
- Data integrity is preserved.
- Accessibility has been considered.
- Architectural boundaries are respected.
- Documentation is updated where necessary.
- No unexplained temporary workarounds or placeholder implementations remain.

## Agent skills

### Issue tracker

Track work in local Markdown. Before reading or publishing tickets,
read `docs/agents/issue-tracker.md`.

### Triage labels

Use the five default triage roles. Before assigning ticket status,
read `docs/agents/triage-labels.md`.

### Domain docs

Use a single-context glossary and ADR directory. Before exploring
the codebase or drafting tickets, read `docs/agents/domain.md`.
