import type { SavedWritingBook, WritingRepository } from "./writing-book";

export interface EditingControl {
  owner: string | null;
  generation: number;
}
export interface WritingObservation {
  raw: unknown;
  lastEditedChapterId?: string;
  control: EditingControl;
}
export interface ControlExpectation {
  revision: number;
  control: EditingControl;
}
export interface ControlledWritingRepository extends WritingRepository {
  readonly ownerId: string;
  inspect(): Promise<WritingObservation>;
  claim(expected: ControlExpectation): Promise<WritingObservation>;
  release(): Promise<void>;
}
export class WritingConflictError extends Error {
  constructor(
    readonly reason: "ownership" | "revision",
    readonly committed: SavedWritingBook,
  ) {
    super(
      reason === "ownership"
        ? "Another tab controls editing. Your draft is preserved."
        : "A newer committed version is available. Your draft is preserved.",
    );
    this.name = "WritingConflictError";
  }
}

/**
 * The selected book is in Trash. Repositories refuse every authoring,
 * reading and recovery command for it rather than opening another book.
 */
export class BookInTrashError extends Error {
  constructor() {
    super(
      "This novel is in Trash. Restore it from Trash to continue. Its writing and any unsaved draft are preserved.",
    );
    this.name = "BookInTrashError";
  }
}

/**
 * The selected library entry no longer exists, for example because it was
 * removed permanently from Trash. Commands for it are refused rather than
 * retargeted to another book.
 */
export class BookMissingError extends Error {
  constructor() {
    super(
      "This novel is no longer in your library. Nothing was saved to another novel; any unsaved draft is still on this page.",
    );
    this.name = "BookMissingError";
  }
}
