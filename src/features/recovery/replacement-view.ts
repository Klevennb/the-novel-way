import { isQuotaFailure } from "../../shared/primitives/storage-errors";
import { bookFileName } from "../book";
import { decodeBackup, encodeBackup } from "./backup-codec";
import {
  MAX_BACKUP_BYTES,
  mebibytes,
  type BackupRepository,
} from "./backup-model";
import {
  OutdatedBackupError,
  sameSavedBook,
  verifyReplacementBackup,
  type VerifiedReplacement,
} from "./book-replacement";
import {
  describeTransfer,
  importTransfer,
  summarizeTransfer,
  type TransferSummary,
} from "./book-transfer";
import type { BookTransfer } from "./transfer-codec";

export interface ReplacementViewPorts {
  repository: BackupRepository;
  /** Flush writing and refuse while unsaved editor work needs attention. */
  prepare(): Promise<void>;
  download(bytes: Uint8Array<ArrayBuffer>, fileName: string): void;
  /** The current time, for dating the backup's file name. */
  now(): string;
  /** Run the handoff with writing input blocked. */
  replace(action: () => Promise<void>): Promise<void>;
  restored(): Promise<void>;
  /** A transferred book replaced the current one. */
  transferred(summary: TransferSummary): void;
}
export interface ReplacementView {
  /** Show or hide the workflow; any earlier verification is discarded. */
  setAvailable(available: boolean): void;
  /** Replace the current book with a transfer once a backup is checked. */
  offerTransfer(transfer: BookTransfer): void;
}
const SAFE_MESSAGE =
  /^(Save or download|The saved book|A picture file|The recovery history|Create or restore|Recovery identity)/;

export function mountReplacementView(
  root: HTMLElement,
  ports: ReplacementViewPorts,
): ReplacementView {
  root.innerHTML = `<section aria-labelledby="replacement-heading"><h2 id="replacement-heading">Transfer backup check</h2>
    <p>Before replacing this novel with a JSON transfer, download and verify its full backup.</p>
    <button id="replacement-download">Download backup of current book</button>
    <label for="replacement-file">Choose the downloaded backup to check</label><input id="replacement-file" type="file" accept=".novelway,application/zip">
    <p id="replacement-message" aria-live="polite"></p><p id="replacement-error" role="alert"></p>
    </section>
    <dialog aria-labelledby="replacement-confirm-title"><h2 id="replacement-confirm-title"></h2><p id="replacement-summary"></p>
    <button id="replacement-keep" autofocus>Keep current book</button><button id="replacement-confirm" data-main>Start new book</button></dialog>`;
  function element<T extends HTMLElement>(selector: string): T {
    const found = root.querySelector<T>(selector);
    if (!found) throw new Error(`Replacement control missing: ${selector}`);
    return found;
  }
  const section = element<HTMLElement>("section");
  const download = element<HTMLButtonElement>("#replacement-download");
  const input = element<HTMLInputElement>("#replacement-file");
  const dialog = element<HTMLDialogElement>("dialog");
  const message = element<HTMLElement>("#replacement-message");
  const error = element<HTMLElement>("#replacement-error");
  let busy = false;
  let verified: VerifiedReplacement | undefined;
  /** A transfer waiting for a checked backup before it may replace the book. */
  let transfer: BookTransfer | undefined;
  const confirm = (title: string, summary: string, action: string) => {
    element("#replacement-confirm-title").textContent = title;
    element("#replacement-summary").textContent = summary;
    element("#replacement-confirm").textContent = action;
    dialog.showModal();
  };

  const discardVerification = () => {
    verified = undefined;
    input.value = "";
  };
  const report = (cause: unknown) => {
    console.error(
      "Transfer backup check failed",
      cause instanceof Error ? cause.name : "Unknown error",
    );
    if (cause instanceof OutdatedBackupError) {
      error.textContent = cause.message;
      return;
    }
    const quota = isQuotaFailure(cause);
    const detail =
      cause instanceof Error && SAFE_MESSAGE.test(cause.message)
        ? ` ${cause.message}`
        : "";
    error.textContent = `${quota ? "Not enough browser storage. " : ""}The current book is unchanged and still active. Check the file and browser storage, then try again.${detail}`;
  };
  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    busy = true;
    input.disabled = download.disabled = true;
    error.textContent = "";
    try {
      await action();
    } catch (cause) {
      report(cause);
    } finally {
      busy = false;
      input.disabled = download.disabled = false;
    }
  };
  /** After a failure, keep verification only if the book is still the same. */
  const stillVerified = async (check: VerifiedReplacement) => {
    try {
      const current = await ports.repository.snapshot();
      return current !== null && sameSavedBook(current.active, check.saved);
    } catch {
      // Unreadable storage cannot confirm the earlier verification.
      return false;
    }
  };

  download.addEventListener("click", () => {
    void run(async () => {
      await ports.prepare();
      const snapshot = await ports.repository.snapshot();
      if (!snapshot)
        throw new Error("Create or restore a book before starting another.");
      ports.download(
        await encodeBackup(snapshot),
        bookFileName(snapshot.active.book, ports.now(), "backup"),
      );
      message.textContent =
        "Backup download requested. Now choose the downloaded file to check it.";
    });
  });
  input.addEventListener("change", () => {
    void run(async () => {
      const file = input.files?.[0];
      if (!file) return;
      discardVerification();
      if (file.size > MAX_BACKUP_BYTES)
        throw new Error(`The package exceeds ${mebibytes(MAX_BACKUP_BYTES)}.`);
      const selected = await decodeBackup(
        new Uint8Array(await file.arrayBuffer()),
      );
      await ports.prepare();
      const check = verifyReplacementBackup(
        await ports.repository.snapshot(),
        selected,
      );
      if (check.kind === "rejected") {
        message.textContent = "";
        error.textContent = check.reason;
        return;
      }
      message.textContent = `Backup checked: it preserves the latest saved “${check.saved.book.title}” and its pictures.`;
      if (!transfer) return;
      verified = check;
      confirm(
        "Replace with the transferred book?",
        `“${check.saved.book.title}” will be replaced by the transferred book ${describeTransfer(summarizeTransfer(transfer))} The current book stays in your checked backup and is pinned here as a retained recovery copy. Books are never merged.`,
        "Import transferred book",
      );
    });
  });
  element("#replacement-keep").addEventListener("click", () => {
    dialog.close();
    if (!transfer) return;
    transfer = undefined;
    discardVerification();
    message.textContent =
      "Importing the transfer was canceled. The current book is unchanged.";
  });

  /** Run the handoff; a failure keeps verification only if still valid. */
  const handoff = async (
    check: VerifiedReplacement,
    action: () => Promise<void>,
  ) => {
    try {
      await ports.replace(async () => {
        await action();
        await ports.restored();
      });
    } catch (cause) {
      if (await stillVerified(check)) throw cause;
      discardVerification();
      throw new OutdatedBackupError();
    }
    discardVerification();
  };
  element("#replacement-confirm").addEventListener("click", () => {
    const check = verified;
    const incoming = transfer;
    dialog.close();
    if (!check || !incoming) return;
    void run(async () => {
      await handoff(check, () =>
        importTransfer(ports.repository, incoming, check),
      );
      transfer = undefined;
      const summary = summarizeTransfer(incoming);
      message.textContent = `Imported “${summary.title}”. The previous book is in your checked backup and in this browser's retained recovery copies.`;
      ports.transferred(summary);
    });
  });

  return {
    setAvailable(available) {
      if (dialog.open) dialog.close();
      discardVerification();
      transfer = undefined;
      section.hidden = !available;
    },
    offerTransfer(incoming) {
      if (dialog.open) dialog.close();
      discardVerification();
      transfer = incoming;
      error.textContent = "";
      message.textContent = `Ready to import “${incoming.active.book.title}” from a JSON transfer. Download a full backup of the current book, then choose that file here so it can be checked.`;
      download.focus();
    },
  };
}
