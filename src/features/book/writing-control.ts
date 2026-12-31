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
/**
 * Whether the page recorded as the editing owner still exists. Browsers
 * know when a page closes, crashes or navigates away even when the page
 * itself could not hand control back. "Unknown" must answer false.
 */
export interface OwnerPresence {
  /** True only when `owner`'s page is certainly gone; waits up to `wait` ms. */
  isGone(owner: string, wait: number): Promise<boolean>;
}
/** For environments that cannot tell: every owner is presumed present. */
export const unknownPresence: OwnerPresence = {
  isGone: () => Promise.resolve(false),
};

/**
 * Whether other writing pages have this book open. Handing editing control
 * back matters only when one does. "Unknown" must answer true, so the
 * choice stays available.
 */
export interface BookTabs {
  othersOpen(): Promise<boolean>;
}
export const unknownTabs: BookTabs = {
  othersOpen: () => Promise.resolve(true),
};

/**
 * The control to judge a change by, once `vanished` (an owner found gone)
 * is known. It is treated as released only if nothing changed since the
 * check; the generation still advances on the next claim or Trash move.
 */
export function releaseVanishedOwner(
  control: EditingControl,
  vanished: EditingControl | undefined,
): EditingControl {
  return vanished &&
    vanished.owner !== null &&
    control.owner === vanished.owner &&
    control.generation === vanished.generation
    ? { ...control, owner: null }
    : control;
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
