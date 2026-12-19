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
