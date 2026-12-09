import { encodeBackup, decodeBackup } from "./backup-codec";
import { orderedChapters } from "../book";
import {
  MAX_BACKUP_BYTES,
  mebibytes,
  snapshotAssetIds,
  type BackupRepository,
  type BackupSnapshot,
} from "./backup-model";

export interface BackupViewPorts {
  repository: BackupRepository;
  prepare(): Promise<void>;
  download(bytes: Uint8Array<ArrayBuffer>): void;
  restored(): Promise<void>;
  replace(action: () => Promise<void>): Promise<void>;
}

export interface BackupView {
  /** Re-read interrupted stages and retained copies; failures are shown. */
  refresh(): Promise<void>;
}

export function mountBackupView(
  root: HTMLElement,
  ports: BackupViewPorts,
): BackupView {
  root.innerHTML = `<section aria-labelledby="backup-title"><h2 id="backup-title">Book backup</h2>
    <button id="full-backup">Download full backup</button>
    <label for="backup-file">Choose full backup</label><input id="backup-file" type="file" accept=".novelway,application/zip">
    <button id="preview-selected">Preview selected backup again</button>
    <p class="help">A full backup includes private authoring material and retained recovery copies. A download request does not prove the file is stored safely outside this browser. Keep and check your downloaded file.</p>
    <p id="backup-message" aria-live="polite"></p><p id="backup-error" role="alert"></p>
    <div id="pending-backups"></div></section>
    <dialog aria-labelledby="restore-title"><h2 id="restore-title">Restore full backup</h2><p id="backup-preview"></p>
    <p>This replaces the active book. Its latest saved state will be pinned locally for recovery. Keep your external backup too.</p>
    <button id="cancel-restore" autofocus>Cancel</button><button id="confirm-restore">Restore this backup</button></dialog>`;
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
  let candidate: BackupSnapshot | undefined;
  let pendingId: string | undefined;
  let returnFocus: HTMLElement = input;
  const report = (cause: unknown) => {
    console.error(
      "Backup operation failed",
      cause instanceof Error ? cause.name : "Unknown error",
    );
    error.textContent = `${cause instanceof Error && cause.name === "QuotaExceededError" ? "Not enough browser storage." : "Backup operation could not finish."} The current book and selected package are preserved. Check the file version and integrity, free storage if needed, then preview again. ${cause instanceof Error && /^(The saved book|Save or download|Create or restore|The package exceeds|The recovery history|Backup exceeds|A picture file|A different picture|The backup's picture)/.test(cause.message) ? cause.message : ""}`;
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
  const preview = (snapshot: BackupSnapshot, id?: string) => {
    returnFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : input;
    candidate = snapshot;
    pendingId = id;
    const chapters = orderedChapters(snapshot.active.book).length;
    const pictures = snapshotAssetIds(snapshot).size;
    element<HTMLElement>("#backup-preview").textContent =
      `${snapshot.active.book.title} · ${chapters} chapter${chapters === 1 ? "" : "s"} · ${pictures} picture${pictures === 1 ? "" : "s"} · ${snapshot.recovery.length} retained recovery copies. Formatting, pictures and writing history are included.`;
    dialog.showModal();
  };
  const refreshCandidates = async () => {
    const container = element<HTMLElement>("#pending-backups");
    container.replaceChildren();
    for (const item of await ports.repository.candidates()) {
      const button = document.createElement("button");
      button.textContent = `Review interrupted restore: ${item.snapshot.active.book.title}`;
      button.addEventListener("click", () => {
        if (!busy) preview(item.snapshot, item.id);
      });
      container.append(button);
    }
    const snapshot = await ports.repository.snapshot();
    for (const record of [...(snapshot?.recovery ?? [])].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    )) {
      const button = document.createElement("button");
      button.textContent = `Review retained copy: ${record.saved.book.title} (${record.createdAt})`;
      button.addEventListener("click", () => {
        if (!busy && snapshot)
          preview({ active: record.saved, recovery: snapshot.recovery });
      });
      container.append(button);
    }
  };
  download.addEventListener("click", () => {
    void run(async () => {
      await ports.prepare();
      const snapshot = await ports.repository.snapshot();
      if (!snapshot)
        throw new Error(
          "Create or restore a book before downloading a full backup.",
        );
      ports.download(await encodeBackup(snapshot));
      message.textContent =
        "Backup download requested. Check the downloaded file and keep an external copy.";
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
      preview(snapshot);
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
    pendingId = undefined;
    if (returnFocus.isConnected) returnFocus.focus();
  });
  element<HTMLElement>("#confirm-restore").addEventListener("click", () => {
    void run(async () => {
      if (!candidate) return;
      const snapshot = candidate;
      const id = pendingId;
      dialog.close();
      await ports.replace(async () => {
        // Resuming an old stage still verifies its captured revision and owner.
        const staged = id ?? (await ports.repository.stage(snapshot));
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
  void refresh();
  return { refresh };
}
