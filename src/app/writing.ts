import { FirstBook } from "../platform/browser/book-context";
import { BrowserBookLibrary } from "../platform/browser/book-library";
import { bindBookLinks, entryId } from "./book-page";
import {
  createStartingBook,
  mountOnboardingView,
  reportingDate,
  openWritingBook,
  EditingWorkspace,
  mountWritingView,
  trashItems,
} from "../features/book";
import { showUnavailableBook, unavailableBook } from "./trashed-book";
import {
  BrowserWritingRepository,
  WRITING_DATABASE_NAME,
} from "../platform/browser/writing-repository";
import { watchWritingChanges } from "../platform/browser/writing-signals";
import { protectWritingLifecycle } from "../platform/browser/writing-lifecycle";
import {
  browserBookTabs,
  browserOwnerPresence,
  holdBookPresence,
  holdOwnerPresence,
} from "../platform/browser/owner-presence";
import { downloadRecovery } from "../platform/browser/recovery-download";
import { browserWritingPlaces } from "../platform/browser/writing-place-store";
import { browserViewChoices } from "../platform/browser/view-choice-store";
import { BrowserBackupRepository } from "../platform/browser/backup-repository";
import { downloadBackup } from "../platform/browser/backup-download";
import { BrowserPictureLibrary } from "../platform/browser/picture-library";
import {
  CheckpointScheduler,
  mountBackupView,
  mountReplacementView,
  mountRestorePointsView,
  mountStorageView,
  mountTransferView,
  mountStorageUpgradeView,
  storageUpgradeState,
  upgradeStoredBook,
} from "../features/recovery";
import { BrowserRestorePoints } from "../platform/browser/restore-point-store";
import { BrowserStorageMaintenance } from "../platform/browser/storage-maintenance";
import { BrowserStorageDurability } from "../platform/browser/storage-durability";
import { downloadStorageDiagnostic } from "../platform/browser/storage-diagnostic";
import { createBrowserBackupRequestLog } from "../platform/browser/backup-request-log";
import {
  purgeExpiredTrash,
  recoverChapterFromPoint,
  type RestoreWorkflowPorts,
} from "./restore-workflows";
import { downloadTransfer } from "../platform/browser/transfer-download";
import type { WritingView } from "../features/book";
import "./writing.css";
import "./idea-board.css";
import "./mind-maps.css";
import "./citations.css";
import { mountOffline } from "./offline";
import {
  loadOnboardingDraft,
  saveOnboardingDraft,
  clearOnboardingDraft,
} from "../platform/browser/onboarding-draft";

const offlineRoot = document.querySelector<HTMLElement>("#offline");
if (offlineRoot && import.meta.env.PROD) mountOffline(offlineRoot);

const root = mountRequired("#app");
const selection = entryId ?? new FirstBook();
const repository = new BrowserWritingRepository(
  undefined,
  undefined,
  selection,
);
const shelfLink = mountRequired(".bookshelf-link");
// The page restores the author's remembered place itself, so the browser's
// own restoration on reload must not compete with it.
history.scrollRestoration = "manual";
// Held before this page can become owner, so others see when it closes.
const presence = holdOwnerPresence(repository.ownerId).catch(
  (error: unknown) => {
    console.error(
      "Could not hold the editing page lock",
      error instanceof Error ? error.name : "Unknown error",
    );
  },
);
let openedId: string | undefined;
const ports = {
  id: () => crypto.randomUUID(),
  now: () => new Date().toISOString(),
};
const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const today = () => reportingDate(ports.now(), timeZone());
let cleanup = () => {};
let currentWorkspace: EditingWorkspace | undefined;
let currentView: WritingView | undefined;
async function openWorkspace(root: HTMLElement): Promise<void> {
  cleanup();
  const bookId = repository.context.entryId;
  // Other pages of this book see this one, so they know control matters.
  if (bookId) holdBookPresence(bookId, repository.ownerId);
  const workspace = await EditingWorkspace.open(
    repository,
    ports,
    browserOwnerPresence,
    bookId ? browserBookTabs(bookId, repository.ownerId) : undefined,
  );
  const pictures = new BrowserPictureLibrary(
    undefined,
    repository.context.entryId,
  );
  // The view has its own Bookshelf link. Hiding this one first keeps the
  // page from shifting after the view restores the author's scroll position.
  shelfLink.hidden = true;
  let view: WritingView;
  try {
    view = mountWritingView(
      root,
      workspace,
      {
        download: downloadRecovery,
        navigate: (href) => location.assign(href),
      },
      pictures,
      browserWritingPlaces,
      browserViewChoices,
    );
  } catch (error) {
    shelfLink.hidden = false;
    throw error;
  }
  bindBookLinks(root, repository.context.entryId);
  currentWorkspace = workspace;
  currentView = view;
  const unwatch = watchWritingChanges(
    WRITING_DATABASE_NAME,
    () => {
      void workspace.refresh();
    },
    repository.context,
  );
  const unprotect = protectWritingLifecycle(workspace, view);
  // Checkpoint after saves commit; opening also expires old points.
  let lastStatus = workspace.session.status;
  const unsubscribe = workspace.session.subscribe(() => {
    const status = workspace.session.status;
    if (status === "saved" && lastStatus !== "saved") checkpoints.saved();
    lastStatus = status;
  });
  void checkpoints.run();
  cleanup = () => {
    unsubscribe();
    unwatch();
    unprotect();
    view.dispose();
    pictures.dispose();
  };
}

async function recordOpening(id: string | undefined) {
  if (!id || id === openedId) return;
  if (entryId === undefined) {
    document.title = "The Novel Way \u00b7 Write";
    history.replaceState(
      null,
      "",
      "/writing.html?entry=" + encodeURIComponent(id) + location.hash,
    );
  }
  const library = new BrowserBookLibrary();
  try {
    await library.opened(id);
    openedId = id;
  } catch (error) {
    console.warn(
      "Could not update last opened time",
      error instanceof Error ? error.name : "Storage error",
    );
  } finally {
    library.close();
  }
}

async function start(root: HTMLElement): Promise<void> {
  await presence;
  const setup =
    location.pathname === "/setup.html" && !repository.context.entryId;
  replacement.setAvailable(false);
  transfer.setBookOpen(false);
  try {
    const additional = setup && (await repository.hasLibraryEntries());
    document.body.classList.toggle("setup", additional);
    const raw = setup ? null : await repository.load();
    await recordOpening(repository.context.entryId);
    const opened = openWritingBook(raw);

    if (opened.kind === "empty") {
      mountOnboardingView(root, {
        allowRestore: !additional,
        today: today(),
        draft: loadOnboardingDraft(),
        remember: saveOnboardingDraft,
        create: async (input) => {
          const book = createStartingBook(input, timeZone(), ports);
          if (setup) await repository.addBook(book);
          else await repository.create(book);
          clearOnboardingDraft();
          await reopen();
        },
      });
    } else if (opened.kind === "recovery") {
      root.innerHTML = `<h1>Your stored book needs recovery</h1><p>This version cannot safely edit the stored content. It has been preserved. Download a recovery copy and use a compatible version of the app.</p><button>Download recovery copy</button>`;
      root.querySelector("button")?.addEventListener("click", () =>
        // An unreadable book has no title this version can trust.
        downloadRecovery(
          JSON.stringify(opened.raw, null, 2),
          "the-novel-way-recovery.json",
        ),
      );
      mountDiagnosticAction(root);
    } else if (storageUpgradeState(raw) === "required") {
      mountStorageUpgradeView(root, {
        raw,
        saved: opened.saved,
        download: downloadRecovery,
        now: ports.now,
        upgrade: async () => {
          try {
            await upgradeStoredBook(raw, backupRepository);
          } finally {
            await backup.refresh();
            await points.refresh();
          }
        },
        reopened: reopen,
      });
    } else {
      await openWorkspace(root);
      replacement.setAvailable(true);
      transfer.setBookOpen(true);
    }
    if (!additional)
      await Promise.all([
        backup.refresh(),
        points.refresh(),
        storage.refresh(),
      ]);
  } catch (cause) {
    const unavailable = unavailableBook(cause);
    if (unavailable) {
      // Every command for this novel is refused; never open another book.
      for (const panel of document.querySelectorAll<HTMLElement>(
        "body > aside:not(#offline)",
      ))
        panel.hidden = true;
      root.replaceChildren();
      showUnavailableBook(root, unavailable);
      return;
    }
    console.error(
      "Could not open stored book",
      cause instanceof Error ? cause.name : "Unknown error",
    );
    root.innerHTML = `<h1>Could not open your book</h1><p role="alert">Browser storage is unavailable or uses an incompatible version. Your stored data has not been replaced. Use a compatible app or check browser permissions. You can try a read-only diagnostic download, including stored pictures, without changing the database. This diagnostic is not an importable full backup.</p><button>Retry opening</button><button id="storage-diagnostic">Download storage diagnostic</button><p id="diagnostic-error" role="alert"></p>`;
    root.querySelector("button")?.addEventListener("click", () => {
      void start(root);
    });
    mountDiagnosticAction(root);
  }
}
function mountDiagnosticAction(root: HTMLElement): void {
  if (!root.querySelector("#storage-diagnostic")) {
    const section = document.createElement("section");
    section.innerHTML = `<p>A read-only storage diagnostic includes stored pictures and is not an importable full backup.</p><button id="storage-diagnostic">Download storage diagnostic</button><p id="diagnostic-error" role="alert"></p>`;
    root.append(section);
  }
  root.querySelector("#storage-diagnostic")?.addEventListener("click", () => {
    void downloadStorageDiagnostic().catch((error: unknown) => {
      console.error(
        "Storage diagnostic failed",
        error instanceof Error ? error.name : "Unknown error",
      );
      const message = root.querySelector("#diagnostic-error");
      if (message)
        message.textContent =
          "Could not read the storage diagnostic. Keep browser data intact and try a compatible app or check storage permissions.";
    });
  });
}
/**
 * Flush writing, refuse while unsaved editor work needs attention, then run a
 * replacement with the writing surface inert so no new input can arrive
 * between the safety copy and the handoff.
 */
function guardedReplacement(unsafe: string) {
  return async (action: () => Promise<void>) => {
    await currentWorkspace?.session.flush();
    if (currentView?.hasUnsafeWork()) throw new Error(unsafe);
    root.inert = true;
    try {
      await action();
    } finally {
      root.inert = false;
    }
  };
}
async function prepareBackup(): Promise<void> {
  if (!currentWorkspace) return;
  await currentWorkspace.session.flush();
  if (currentView?.hasUnsafeWork())
    throw new Error(
      "Save or download your unsaved draft before restoring or making a full backup.",
    );
}
async function reopen(): Promise<void> {
  cleanup();
  shelfLink.hidden = false;
  currentWorkspace = undefined;
  currentView = undefined;
  await start(root);
}

function mountRequired(selector: string): HTMLElement {
  const found = document.querySelector<HTMLElement>(selector);
  if (!found) throw new Error(`Mount is missing: ${selector}`);
  return found;
}
const restorePoints = new BrowserRestorePoints(undefined, {
  entryId: selection,
});
// Lists every retained copy, including those held by interrupted restores.
const backupRepository = new BrowserBackupRepository(undefined, {
  entryId: selection,
});
const workflows: RestoreWorkflowPorts = {
  workspace: () => currentWorkspace,
  hasUnsafeWork: () => currentView?.hasUnsafeWork() ?? false,
  points: restorePoints,
  writing: ports,
};
const backup = mountBackupView(mountRequired("#backup"), {
  repository: backupRepository,
  inspect: () => repository.inspect(),
  legacy: {
    history: () => backupRepository.legacyHistory(),
    candidates: () => backupRepository.legacyCandidates(),
    diagnostic: () => downloadStorageDiagnostic(),
  },
  reminder: {
    log: createBrowserBackupRequestLog(repository.context),
    now: ports.now,
    saved: async () => {
      const opened = openWritingBook(await repository.load());
      return opened.kind === "editable" ? opened.saved : null;
    },
    notice: () => document.querySelector<HTMLElement>("#backup-notice"),
  },
  download: downloadBackup,
  now: ports.now,
  prepare: prepareBackup,
  replace: guardedReplacement(
    "Save or download your unsaved draft before restoring. Your draft remains available in the editor.",
  ),
  restored: reopen,
});
// Transfer files and their backup check sit in the collapsed More download
// options area, so Back up this book stays the one backup action (ADR 0064).
function moreDownloadsHost(id: string): HTMLElement {
  const host = document.createElement("div");
  host.id = id;
  backup.moreDownloads.append(host);
  return host;
}
const transferHost = moreDownloadsHost("transfer");
const replacementHost = moreDownloadsHost("replacement");
const replacement = mountReplacementView(replacementHost, {
  repository: new BrowserBackupRepository(undefined, { entryId: selection }),
  download: downloadBackup,
  now: ports.now,
  prepare: prepareBackup,
  replace: guardedReplacement(
    "Save or download your unsaved draft before importing a transfer. Your draft remains available in the editor.",
  ),
  restored: reopen,
  transferred: (summary) => transfer.showImported(summary),
});
const transfer = mountTransferView(transferHost, {
  repository: new BrowserBackupRepository(undefined, { entryId: selection }),
  download: downloadTransfer,
  prepare: prepareBackup,
  now: ports.now,
  replace: guardedReplacement(
    "Save or download your unsaved draft before importing a book transfer. Your draft remains available in the editor.",
  ),
  restored: reopen,
  replaceBook: (incoming) => replacement.offerTransfer(incoming),
});
const points = mountRestorePointsView(mountRequired("#restore-points"), {
  history: () => backupRepository.history(),
  now: ports.now,
  restoreBook: (record, history) => backup.previewRetained(record, history),
  recoverChapter: (record, chapterId) =>
    recoverChapterFromPoint(workflows, record, chapterId),
  remove: (id) => restorePoints.remove(id),
});
const storage = mountStorageView(mountRequired("#storage"), {
  maintenance: new BrowserStorageMaintenance(),
  durability: new BrowserStorageDurability(navigator.storage),
  now: ports.now,
  trash: () =>
    currentWorkspace ? trashItems(currentWorkspace.session.state.book) : null,
  purgeTrash: () => purgeExpiredTrash(workflows),
  prepare: prepareBackup,
});
const checkpoints = new CheckpointScheduler(
  restorePoints,
  ports.now,
  (state) => {
    points.showCheckpoint(state);
    if (state.kind === "failed" && state.quota) storage.showPressure();
  },
);
void start(root);
