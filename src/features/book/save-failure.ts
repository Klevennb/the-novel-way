import { isQuotaFailure } from "../../shared/primitives/storage-errors";
import {
  BookInTrashError,
  BookMissingError,
  WritingConflictError,
} from "./writing-control";

/** Only explicitly author-facing repository errors may supply their own text. */
export class MissingPictureError extends Error {
  constructor() {
    super(
      "A picture file is missing from this browser. Download a recovery copy and add the picture again.",
    );
  }
}

export function saveFailureMessage(error: unknown): string {
  if (
    error instanceof WritingConflictError ||
    error instanceof BookInTrashError ||
    error instanceof BookMissingError ||
    error instanceof MissingPictureError
  )
    return error.message;

  const name = error instanceof Error ? error.name : "Unknown";
  if (import.meta.env.DEV) console.warn("Book save failed", name);
  if (isQuotaFailure(error))
    return "Browser storage is full. Free up space on this device, then choose Retry save.";
  switch (name) {
    case "BlockedError":
      return "Another tab may be blocking storage. Close other tabs running The Novel Way, then choose Retry save.";
    case "VersionError":
    case "VersionChangeError":
    case "DatabaseClosedError":
      return "The browser’s storage may have changed. Download a recovery copy before reloading this tab.";
    case "UnknownError":
      return "The browser couldn’t save your changes. Choose Retry save or download a recovery copy.";
    default:
      return "Your changes couldn’t be saved. Keep this tab open and download a recovery copy.";
  }
}
