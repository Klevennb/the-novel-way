import { isQuotaFailure } from "../../shared/primitives/storage-errors";
import {
  mountStartingBookForm,
  type OnboardingDraft,
  type StartingBookInput,
  type WritingBook,
} from "../book";
import { decodeBackup, encodeBackup } from "./backup-codec";
import {
  MAX_BACKUP_BYTES,
  mebibytes,
  type BackupRepository,
} from "./backup-model";
import {
  OutdatedBackupError,
  sameSavedBook,
  startAnotherBook,
  verifyReplacementBackup,
  type VerifiedReplacement,
} from "./book-replacement";

export interface ReplacementViewPorts {
  repository: BackupRepository;
  /** Flush writing and refuse while unsaved editor work needs attention. */
  prepare(): Promise<void>;
  download(bytes: Uint8Array<ArrayBuffer>): void;
  /** Run the handoff with writing input blocked. */
  replace(action: () => Promise<void>): Promise<void>;
  restored(): Promise<void>;
  today(): string;
  draft: {
    load(): OnboardingDraft | undefined;
    save(draft: OnboardingDraft): void;
    clear(): void;
  };
  newBook(input: StartingBookInput): WritingBook;
}
export interface ReplacementView {
  /** Show or hide the workflow; any earlier verification is discarded. */
  setAvailable(available: boolean): void;
}
const SAFE_MESSAGE =
  /^(Save or download|The saved book|A picture file|The recovery history|Create or restore)/;

export function mountReplacementView(
  root: HTMLElement,
  ports: ReplacementViewPorts,
): ReplacementView {
  root.innerHTML = `<section aria-labelledby="replacement-heading"><h2 id="replacement-heading">Start another book</h2>
    <p>The app keeps one active book. Starting another book replaces it, so first download a full backup of this book, then choose that downloaded file so it can be checked. A download request alone does not prove the file was saved.</p>
    <button id="replacement-download">Download backup of current book</button>
    <label for="replacement-file">Choose the downloaded backup to check</label><input id="replacement-file" type="file" accept=".novelway,application/zip">
    <p id="replacement-message" aria-live="polite"></p><p id="replacement-error" role="alert"></p>
    <div id="replacement-setup" hidden><h3>New book setup</h3>
    <p>You can keep writing in the current book meanwhile. Any change you make now needs a new backup before the new book can start.</p>
    <div data-form></div><button id="replacement-cancel" type="button">Cancel starting another book</button></div></section>
    <dialog aria-labelledby="replacement-confirm-title"><h2 id="replacement-confirm-title">Start the new book?</h2><p id="replacement-summary"></p>
    <button id="replacement-keep" autofocus>Keep current book</button><button id="replacement-confirm">Start new book</button></dialog>`;
  function element<T extends HTMLElement>(selector: string): T {
    const found = root.querySelector<T>(selector);
    if (!found) throw new Error(`Replacement control missing: ${selector}`);
    return found;
  }
  const section = element<HTMLElement>("section");
  const download = element<HTMLButtonElement>("#replacement-download");
  const input = element<HTMLInputElement>("#replacement-file");
  const setup = element<HTMLElement>("#replacement-setup");
  const formHost = element<HTMLElement>("[data-form]");
  const dialog = element<HTMLDialogElement>("dialog");
  const message = element<HTMLElement>("#replacement-message");
  const error = element<HTMLElement>("#replacement-error");
  let busy = false;
  let verified: VerifiedReplacement | undefined;
  let pending: StartingBookInput | undefined;

  const discardVerification = () => {
    verified = undefined;
    pending = undefined;
    formHost.replaceChildren();
    setup.hidden = true;
    input.value = "";
  };
  const report = (cause: unknown) => {
    console.error(
      "Starting another book failed",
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

  const showSetup = (check: VerifiedReplacement) => {
    verified = check;
    formHost.replaceChildren();
    mountStartingBookForm(
      formHost,
      {
        idPrefix: "replacement",
        titleLabel: "New book title",
        authorLabel: "New book author (optional)",
        submit: "Review new book",
        failure:
          "The new book could not be prepared. The current book is unchanged.",
      },
      {
        today: ports.today(),
        draft: ports.draft.load(),
        remember: ports.draft.save,
        create: async (values) => {
          pending = values;
          element("#replacement-summary").textContent =
            `“${check.saved.book.title}” will be replaced by the new book “${values.title}”. Its latest saved state stays in your checked backup and is pinned here as a retained recovery copy. Books are never merged.`;
          dialog.showModal();
        },
      },
    );
    setup.hidden = false;
    element<HTMLInputElement>("#replacement-title").focus();
  };

  download.addEventListener("click", () => {
    void run(async () => {
      await ports.prepare();
      const snapshot = await ports.repository.snapshot();
      if (!snapshot)
        throw new Error("Create or restore a book before starting another.");
      ports.download(await encodeBackup(snapshot));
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
      message.textContent = `Backup checked: it preserves the latest saved “${check.saved.book.title}” and its pictures. Choose how the new book starts.`;
      showSetup(check);
    });
  });
  element("#replacement-cancel").addEventListener("click", () => {
    discardVerification();
    ports.draft.clear();
    message.textContent =
      "Starting another book was canceled. The current book is unchanged.";
    download.focus();
  });
  element("#replacement-keep").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    pending = undefined;
  });
  element("#replacement-confirm").addEventListener("click", () => {
    const check = verified;
    const values = pending;
    dialog.close();
    if (!check || !values) return;
    void run(async () => {
      try {
        await ports.replace(async () => {
          await startAnotherBook(
            ports.repository,
            check,
            ports.newBook(values),
          );
          await ports.restored();
        });
      } catch (cause) {
        if (await stillVerified(check)) throw cause;
        discardVerification();
        throw new OutdatedBackupError();
      }
      discardVerification();
      ports.draft.clear();
      message.textContent = `Started “${values.title}”. The previous book is in your checked backup and in this browser's retained recovery copies.`;
    });
  });

  return {
    setAvailable(available) {
      if (dialog.open) dialog.close();
      discardVerification();
      section.hidden = !available;
    },
  };
}
