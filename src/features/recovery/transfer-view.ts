import { isQuotaFailure } from "../../shared/primitives/storage-errors";
import { ExistingBookError, type BackupRepository } from "./backup-model";
import {
  createTransfer,
  describeOmissions,
  describeTransfer,
  importTransfer,
  summarizeTransfer,
  type TransferSummary,
} from "./book-transfer";
import {
  decodeTransfer,
  encodeTransfer,
  MAX_TRANSFER_BYTES,
  TransferRejectedError,
  type BookTransfer,
} from "./transfer-codec";
import { mebibytes } from "./backup-model";

export interface TransferViewPorts {
  repository: BackupRepository;
  /** Flush writing and refuse while unsaved editor work needs attention. */
  prepare(): Promise<void>;
  download(bytes: Uint8Array<ArrayBuffer>): void;
  now(): string;
  /** Run an import into an empty installation with writing input blocked. */
  replace(action: () => Promise<void>): Promise<void>;
  restored(): Promise<void>;
  /** Continue replacing an open book through the checked-backup workflow. */
  replaceBook(transfer: BookTransfer): void;
}
export interface TransferView {
  /** Exporting needs an open book; importing over one needs replacement. */
  setBookOpen(open: boolean): void;
  /** List the pictures still to reattach after an import. */
  showImported(summary: TransferSummary): void;
}
const SAFE_MESSAGE =
  /^(Save or download|A picture file|The recovery history|The saved book|Create or restore|Recovery identity)/;

export function mountTransferView(
  root: HTMLElement,
  ports: TransferViewPorts,
): TransferView {
  root.innerHTML = `<section aria-labelledby="transfer-heading"><h3 id="transfer-heading">Book transfer</h3>
    <p><strong>Pictures not included.</strong></p>
    <p class="help">A JSON transfer moves the book's chapters, formatting, notes, writing history, goal, preferences, trash and retained recovery copies to another computer. Pictures not included: each picture keeps its place, caption, description and notes so you can reattach its file there. Use a full backup to keep picture files.</p>
    <button id="transfer-export">Export JSON (pictures not included)</button>
    <label for="transfer-file">Import JSON (pictures not included)</label><input id="transfer-file" type="file" accept=".json,application/json">
    <p id="transfer-message" aria-live="polite"></p><p id="transfer-error" role="alert"></p>
    <ul id="transfer-omitted" aria-label="Pictures to reattach" hidden></ul></section>
    <dialog aria-labelledby="transfer-title"><h2 id="transfer-title">Import book transfer</h2><p id="transfer-preview"></p><p id="transfer-consequence"></p>
    <button id="transfer-cancel" autofocus>Cancel</button><button id="transfer-confirm" data-main>Import book</button></dialog>`;
  function element<T extends HTMLElement>(selector: string): T {
    const found = root.querySelector<T>(selector);
    if (!found) throw new Error(`Transfer control missing: ${selector}`);
    return found;
  }
  const exportButton = element<HTMLButtonElement>("#transfer-export");
  const input = element<HTMLInputElement>("#transfer-file");
  const dialog = element<HTMLDialogElement>("dialog");
  const confirm = element<HTMLButtonElement>("#transfer-confirm");
  const message = element<HTMLElement>("#transfer-message");
  const error = element<HTMLElement>("#transfer-error");
  const omitted = element<HTMLUListElement>("#transfer-omitted");
  let busy = false;
  let bookOpen = false;
  let candidate: BookTransfer | undefined;

  const report = (cause: unknown) => {
    console.error(
      "Book transfer failed",
      cause instanceof Error ? cause.name : "Unknown error",
    );
    if (
      cause instanceof TransferRejectedError ||
      cause instanceof ExistingBookError
    ) {
      error.textContent = `${cause.message} Nothing was imported or changed.`;
      return;
    }
    const detail =
      cause instanceof Error && SAFE_MESSAGE.test(cause.message)
        ? ` ${cause.message}`
        : "";
    error.textContent = `${isQuotaFailure(cause) ? "Not enough browser storage. " : ""}The book transfer could not finish. Any current book is unchanged; check the file and browser storage, then try again.${detail}`;
  };
  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    busy = true;
    input.disabled = exportButton.disabled = true;
    error.textContent = "";
    try {
      await action();
    } catch (cause) {
      report(cause);
    } finally {
      busy = false;
      input.disabled = exportButton.disabled = false;
    }
  };
  const showImported = (summary: TransferSummary) => {
    const lines = describeOmissions(summary);
    omitted.replaceChildren(
      ...lines.map((line) => {
        const item = document.createElement("li");
        item.textContent = line;
        return item;
      }),
    );
    omitted.hidden = !lines.length;
    message.textContent = `Imported “${summary.title}”. ${summary.omittedPictures ? `${summary.omittedPictures} picture file${summary.omittedPictures === 1 ? " was" : "s were"} not included; reattach ${summary.omittedPictures === 1 ? "it" : "each"} from the Pictures panel.` : "It had no pictures to reattach."}`;
  };

  exportButton.addEventListener("click", () => {
    void run(async () => {
      await ports.prepare();
      const snapshot = await ports.repository.snapshot();
      if (!snapshot)
        throw new Error("Create or restore a book before exporting it.");
      const transfer = createTransfer(snapshot, ports.now());
      ports.download(encodeTransfer(transfer));
      const { omittedPictures, omittedCover } = summarizeTransfer(transfer);
      message.textContent =
        `JSON transfer download requested. ${omittedPictures} picture file${omittedPictures === 1 ? " is" : "s are"} not included; keep a full backup for them.` +
        (omittedCover ? " Cover image omitted: " + omittedCover + "." : "");
    });
  });
  input.addEventListener("change", () => {
    void run(async () => {
      const file = input.files?.[0];
      if (!file) return;
      omitted.hidden = true;
      message.textContent = "";
      if (file.size > MAX_TRANSFER_BYTES)
        throw new TransferRejectedError(
          `The file is larger than the ${mebibytes(MAX_TRANSFER_BYTES)} transfer limit.`,
        );
      candidate = decodeTransfer(new Uint8Array(await file.arrayBuffer()));
      element("#transfer-preview").textContent = describeTransfer(
        summarizeTransfer(candidate),
      );
      element("#transfer-consequence").textContent = bookOpen
        ? "Importing replaces the current book. Next, download a full backup of the current book and choose it in “Transfer backup check” so it can be checked. Books are never merged."
        : "This browser has no book yet, so the transferred book becomes the active book. Its writing history is kept and not counted as new writing.";
      confirm.textContent = bookOpen ? "Continue to replace" : "Import book";
      dialog.showModal();
    });
  });
  element("#transfer-cancel").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    candidate = undefined;
    input.value = "";
  });
  confirm.addEventListener("click", () => {
    const transfer = candidate;
    dialog.close();
    if (!transfer) return;
    if (bookOpen) {
      ports.replaceBook(transfer);
      message.textContent = `Download and check a full backup in “Transfer backup check” to finish importing “${transfer.active.book.title}”.`;
      return;
    }
    void run(async () => {
      await ports.replace(async () => {
        await importTransfer(ports.repository, transfer, null);
        await ports.restored();
      });
      showImported(summarizeTransfer(transfer));
    });
  });

  return {
    setBookOpen(open) {
      bookOpen = open;
      exportButton.hidden = !open;
      if (dialog.open) dialog.close();
    },
    showImported,
  };
}
