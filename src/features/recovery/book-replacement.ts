import {
  bookAssetIds,
  isNewWritingBook,
  savedWritingBookSchema,
  type SavedWritingBook,
  type WritingBook,
} from "../book";
import type { BackupRepository, BackupSnapshot } from "./backup-model";

/**
 * The outcome of checking a selected full backup before starting another
 * book. Only a verified result can authorize replacement.
 */
export type ReplacementCheck =
  | { kind: "verified"; saved: SavedWritingBook }
  | { kind: "rejected"; reason: string };
export type VerifiedReplacement = Extract<
  ReplacementCheck,
  { kind: "verified" }
>;

/** The active book changed after its backup was verified. */
export class OutdatedBackupError extends Error {
  constructor() {
    super(
      "The book changed after its backup was checked. Download a new full backup and choose it to continue. The current book is unchanged.",
    );
    this.name = "OutdatedBackupError";
  }
}

/** Compare two saved books by their validated, normalized representation. */
export function sameSavedBook(
  left: SavedWritingBook,
  right: SavedWritingBook,
): boolean {
  return (
    JSON.stringify(savedWritingBookSchema.parse(left)) ===
    JSON.stringify(savedWritingBookSchema.parse(right))
  );
}

const rejected = (reason: string): ReplacementCheck => ({
  kind: "rejected",
  reason,
});

/**
 * A selected package preserves the current book only if it holds this exact
 * saved revision and byte-identical copies of every picture that book uses.
 * Retained recovery copies stay in local storage; they are not required here.
 */
export function verifyReplacementBackup(
  current: BackupSnapshot | null,
  selected: BackupSnapshot,
): ReplacementCheck {
  if (!current) return rejected("There is no active book to replace.");
  if (selected.active.book.id !== current.active.book.id)
    return rejected(
      "This backup is of a different book. Choose the full backup you downloaded of the current book.",
    );
  if (!sameSavedBook(selected.active, current.active))
    return rejected(
      "This backup does not contain the latest saved writing. Download a new full backup and choose that file.",
    );
  const stored = new Map(
    (current.assets ?? []).map((asset) => [asset.metadata.id, asset.metadata]),
  );
  const carried = new Map(
    (selected.assets ?? []).map((asset) => [asset.metadata.id, asset.metadata]),
  );
  for (const id of bookAssetIds(current.active.book)) {
    const local = stored.get(id);
    const packaged = carried.get(id);
    if (
      !local ||
      !packaged ||
      JSON.stringify(local) !== JSON.stringify(packaged)
    )
      return rejected(
        "This backup does not carry every picture file the current book uses. Download a new full backup and choose that file.",
      );
  }
  return { kind: "verified", saved: current.active };
}

/**
 * Stage the new book and switch to it. Staging pins a safety copy of the
 * current book and refuses unless it still equals the verified revision;
 * activation repeats that comparison atomically with the pointer switch.
 */
export async function startAnotherBook(
  repository: BackupRepository,
  verified: VerifiedReplacement,
  book: WritingBook,
): Promise<void> {
  const saved = savedWritingBookSchema.parse({ revision: 0, book });
  if (!isNewWritingBook(saved.book))
    throw new Error(
      "A new book must start with empty chapters and no writing history.",
    );
  const id = await repository.stage(
    { active: saved, recovery: [] },
    { expected: verified.saved, reason: "pre-replacement" },
  );
  await repository.activate(id);
}
