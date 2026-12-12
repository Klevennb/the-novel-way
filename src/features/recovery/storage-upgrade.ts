import { openWritingBook } from "../book";
import type { BackupRepository } from "./backup-model";
import { sameSavedBook } from "./book-replacement";
import { stableJson } from "./restore-points";

/** Unknown versions are preserved, never guessed or downgraded. */
export function storageUpgradeState(
  raw: unknown,
): "current" | "required" | "unsupported" {
  const opened = openWritingBook(raw);
  if (opened.kind === "empty") return "current";
  if (opened.kind !== "editable") return "unsupported";
  return stableJson(raw) === stableJson(opened.saved) ? "current" : "required";
}

/**
 * Only an explicit author action calls this workflow. Launch only inspects:
 * an interrupted attempt therefore reopens the preserved book read-only.
 * The repository pins, stages, validates media and atomically switches heads.
 */
export async function upgradeStoredBook(
  raw: unknown,
  repository: BackupRepository,
): Promise<void> {
  const opened = openWritingBook(raw);
  if (opened.kind !== "editable" || storageUpgradeState(raw) !== "required")
    throw new Error(
      "This stored book cannot be upgraded by this version. Download a recovery copy and use a compatible app.",
    );
  const snapshot = await repository.snapshot();
  if (!snapshot || !sameSavedBook(snapshot.active, opened.saved))
    throw new Error(
      "The saved book changed. Reopen it before upgrading; nothing was replaced.",
    );
  const stage = await repository.stage(snapshot, {
    expected: opened.saved,
    reason: "pre-migration",
  });
  await repository.activate(stage);
}
