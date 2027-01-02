import { encodeBackup, decodeBackup } from "./backup-codec";
import { setLiveText } from "../../shared/ui/live-text";
import {
  bookFileName,
  orderedChapters,
  type SavedWritingBook,
  type WritingObservation,
} from "../book";
import {
  coverDetails,
  MAX_BACKUP_BYTES,
  mebibytes,
  snapshotAssetIds,
  type BackupRepository,
  type BackupSnapshot,
  type RecoveryRecord,
} from "./backup-model";
import {
  backupReminder,
  reminderText,
  type BackupReminder,
  type BackupRequestLog,
} from "./backup-reminder";
import { renderBackupNotice } from "./backup-notice-view";

export interface BackupViewPorts {
  repository: BackupRepository;
  inspect(): Promise<WritingObservation>;
  prepare(): Promise<void>;
  download(bytes: Uint8Array<ArrayBuffer>, fileName: string): void;
  /** The current time, for dating the backup's file name. */
  now(): string;
  restored(): Promise<void>;
  replace(action: () => Promise<void>): Promise<void>;
  legacy?: {
    history(): Promise<RecoveryRecord[]>;
    candidates(): Promise<import("./backup-model").RestoreCandidate[]>;
    diagnostic(): Promise<void>;
  };
  /** Remembers download requests to remind gently about external backups. */
  reminder?: {
    log: BackupRequestLog;
    now(): string;
    saved(): Promise<SavedWritingBook | null>;
    /** Where the short reminder goes, beside the save status, if shown. */
    notice?(): HTMLElement | null;
  };
}

export interface BackupView {
  /** Re-read interrupted stages and the reminder; failures are shown. */
  refresh(): Promise<void>;
  /** Preview restoring the whole book from a retained restore point. */
  previewRetained(record: RecoveryRecord, history: RecoveryRecord[]): void;
  /**
   * Where secondary downloads go, inside the collapsed More download
   * options area below Back up this book, ahead of legacy recovery.
   */
  readonly moreDownloads: HTMLElement;
}

export function mountBackupView(
  root: HTMLElement,
  ports: BackupViewPorts,
): BackupView {
  root.innerHTML = `<section aria-labelledby="backup-title"><h2 id="backup-title">Book backup</h2>
    <button id="full-backup">Back up this book</button>
    <label for="backup-file">Choose full backup</label><input id="backup-file" type="file" accept=".novelway,application/zip">
    <button id="preview-selected">Preview selected backup again</button>
    <p class="help">A full backup includes private authoring material and retained recovery copies. A download request does not prove the file is stored safely outside this browser. Keep and check your downloaded file.</p>
    <p id="backup-reminder" aria-live="polite"></p>
    <p id="backup-message" aria-live="polite"></p><p id="backup-error" role="alert"></p>
    <div id="pending-backups"></div>
    <details id="more-downloads"><summary>More download options</summary>
    <p class="help">Files for moving a book to another computer and for recovering older records. To keep this book safe, use Back up this book.</p>
    <div data-more-downloads></div>
    <section id="legacy-recovery" aria-labelledby="legacy-title" hidden><h3 id="legacy-title">Earlier books and legacy recovery</h3><p>These retained copies are separate from this book's history and backups. Restoring one replaces only the currently selected book after preserving its saved state.</p><button id="legacy-diagnostic">Download storage diagnostic for all books and pictures</button><div id="legacy-copies"></div><p id="legacy-error" role="alert"></p></section></details></section>
    <dialog aria-labelledby="restore-title"><h2 id="restore-title">Restore full backup</h2><p id="backup-preview"></p>
    <p>This replaces the active book. Its latest saved state will be pinned locally for recovery. Keep your external backup too.</p>
    <button id="cancel-restore" autofocus>Cancel</button><button id="confirm-restore" data-main>Restore this backup</button></dialog>`;
  function element<T extends HTMLElement>(selector: string): T {
    const found = root.querySelector<T>(selector);
    if (!found) throw new Error(`Backup control missing: ${selector}`);
    return found;
  }
  const input = element<HTMLInputElement>("#backup-file");
  const download = element<HTMLButtonElement>("#full-backup");
  const dialog = element<HTMLDialogElement>("dialog");
  const message = element<HTMLElement>("#backup-message");
  const error = element<HTMLElement>("#backup-error");
  let busy = false;
  let candidate:
    | { snapshot: BackupSnapshot; id?: string; reviewed?: WritingObservation }
    | undefined;
  let returnFocus: HTMLElement = input;
  const report = (cause: unknown) => {
    console.error(
      "Backup operation failed",
      cause instanceof Error ? cause.name : "Unknown error",
    );
    error.textContent = `${cause instanceof Error && cause.name === "QuotaExceededError" ? "Not enough browser storage." : "Backup operation could not finish."} The current book and selected package are preserved. Check the file version and integrity, free storage if needed, then preview again. ${cause instanceof Error && /^(The saved book|Save or download|Create or restore|The package exceeds|The recovery history|Backup exceeds|A picture file|A different picture|The backup's picture)/.test(cause.message) ? cause.message : ""}`;
  };
  const setBusy = (pending: boolean) => {
    busy = pending;
    input.disabled = download.disabled = pending;
    for (const button of root.querySelectorAll<HTMLButtonElement>(
      "#pending-backups button, #legacy-copies button",
    ))
      button.disabled = pending;
  };
  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    error.textContent = "";
    try {
      await action();
    } catch (cause) {
      report(cause);
    } finally {
      setBusy(false);
    }
  };
  const preview = async (snapshot: BackupSnapshot, id?: string) => {
    returnFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : input;
    if (id) candidate = { snapshot, id };
    else {
      await ports.prepare();
      candidate = { snapshot, reviewed: await ports.inspect() };
    }
    const chapters = orderedChapters(snapshot.active.book).length;
    const pictures = snapshotAssetIds(snapshot).size;
    element<HTMLElement>("#backup-preview").textContent =
      `${snapshot.active.book.title} · ${chapters} chapter${chapters === 1 ? "" : "s"} · ${pictures} picture${pictures === 1 ? "" : "s"} · ${snapshot.recovery.length} retained recovery copies. Formatting, pictures and writing history are included.`;
    element<HTMLElement>("#backup-preview").append(
      " " + coverDetails(snapshot).join(" "),
    );
    dialog.showModal();
  };
  const refreshCandidates = async () => {
    const container = element<HTMLElement>("#pending-backups");
    container.replaceChildren();
    for (const item of await ports.repository.candidates()) {
      const button = document.createElement("button");
      button.disabled = busy;
      button.textContent = `Review interrupted restore: ${item.snapshot.active.book.title}`;
      button.addEventListener("click", () => {
        void run(() => preview(item.snapshot, item.id));
      });
      container.append(button);
    }
    if (ports.legacy) {
      // Shown only when there is something to recover or read.
      const section = element("#legacy-recovery");
      const legacy = element("#legacy-copies");
      legacy.replaceChildren();
      element("#legacy-error").textContent = "";
      try {
        const records = (await ports.legacy.history()).sort(
          (left, right) =>
            right.createdAt.localeCompare(left.createdAt) ||
            right.saved.revision - left.saved.revision,
        );
        const candidates = await ports.legacy.candidates();
        for (const snapshot of [
          ...records.map((record) => ({
            active: record.saved,
            recovery: [record],
          })),
          ...candidates.map((candidate) => candidate.snapshot),
        ]) {
          const button = document.createElement("button");
          button.disabled = busy;
          button.textContent = `Review legacy recovery: ${snapshot.active.book.title} · revision ${snapshot.active.revision}`;
          button.addEventListener("click", () => {
            void run(() => preview(snapshot));
          });
          legacy.append(button);
        }
        section.hidden = !legacy.childElementCount;
      } catch (cause) {
        section.hidden = false;
        console.error(
          "Legacy recovery could not be read",
          cause instanceof Error ? cause.name : "Unknown error",
        );
        element("#legacy-error").textContent =
          "Some older records cannot be read. They are preserved; download a storage diagnostic and use a compatible app for recovery. This book's backups remain available.";
      }
    }
    await refreshReminder();
  };
  const refreshReminder = async () => {
    const reminder = ports.reminder;
    const saved = reminder ? await reminder.saved() : null;
    const due: BackupReminder =
      reminder && saved
        ? backupReminder(saved, reminder.log.read(), reminder.now())
        : { kind: "none" };
    setLiveText(element<HTMLElement>("#backup-reminder"), reminderText(due));
    const slot = reminder?.notice?.();
    if (slot) renderBackupNotice(slot, due, download);
  };
  element("#legacy-diagnostic").addEventListener("click", () => {
    void run(async () => {
      await ports.legacy?.diagnostic();
    });
  });
  download.addEventListener("click", () => {
    void run(async () => {
      await ports.prepare();
      const snapshot = await ports.repository.snapshot();
      if (!snapshot)
        throw new Error(
          "Create or restore a book before downloading a full backup.",
        );
      ports.download(
        await encodeBackup(snapshot),
        bookFileName(snapshot.active.book, ports.now(), "backup"),
      );
      ports.reminder?.log.record({
        bookId: snapshot.active.book.id,
        revision: snapshot.active.revision,
        requestedAt: ports.reminder.now(),
      });
      message.textContent =
        "Backup download requested. Check the downloaded file and keep an external copy.";
      await refreshReminder();
    });
  });
  const readSelected = () => {
    void run(async () => {
      const file = input.files?.[0];
      if (!file) return;
      if (file.size > MAX_BACKUP_BYTES)
        throw new Error(
          `The package exceeds the ${mebibytes(MAX_BACKUP_BYTES)} limit.`,
        );
      const snapshot = await decodeBackup(
        new Uint8Array(await file.arrayBuffer()),
      );
      await preview(snapshot);
    });
  };
  input.addEventListener("change", readSelected);
  element<HTMLElement>("#preview-selected").addEventListener(
    "click",
    readSelected,
  );
  element<HTMLElement>("#cancel-restore").addEventListener("click", () =>
    dialog.close(),
  );
  dialog.addEventListener("close", () => {
    candidate = undefined;
    if (returnFocus.isConnected) returnFocus.focus();
  });
  element<HTMLElement>("#confirm-restore").addEventListener("click", () => {
    void run(async () => {
      if (!candidate) return;
      const { snapshot, id, reviewed } = candidate;
      dialog.close();
      await ports.replace(async () => {
        // Resuming an old stage still verifies its captured revision and owner.
        const staged =
          id ?? (await ports.repository.stage(snapshot, { reviewed }));
        await ports.repository.activate(staged);
        await ports.restored();
      });
      message.textContent =
        "Backup restored. The prior saved book remains in retained recovery copies.";
      input.value = "";
      await refreshCandidates();
    });
  });
  const refresh = () => refreshCandidates().catch(report);
  return {
    refresh,
    moreDownloads: element<HTMLElement>("[data-more-downloads]"),
    previewRetained(record, history) {
      void run(() => preview({ active: record.saved, recovery: history }));
    },
  };
}
