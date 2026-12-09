import {
  createStartingBook,
  mountOnboardingView,
  reportingDate,
  openWritingBook,
  EditingWorkspace,
  mountWritingView,
} from "../features/book";
import {
  BrowserWritingRepository,
  WRITING_DATABASE_NAME,
} from "../platform/browser/writing-repository";
import { watchWritingChanges } from "../platform/browser/writing-signals";
import { protectWritingLifecycle } from "../platform/browser/writing-lifecycle";
import { downloadRecovery } from "../platform/browser/recovery-download";
import { BrowserBackupRepository } from "../platform/browser/backup-repository";
import { downloadBackup } from "../platform/browser/backup-download";
import { BrowserPictureLibrary } from "../platform/browser/picture-library";
import { mountBackupView } from "../features/recovery";
import type { WritingView } from "../features/book";
import "./writing.css";
import { mountOffline } from "./offline";
import {
  loadOnboardingDraft,
  saveOnboardingDraft,
  clearOnboardingDraft,
} from "../platform/browser/onboarding-draft";

const offlineRoot = document.querySelector<HTMLElement>("#offline");
if (offlineRoot && import.meta.env.PROD) mountOffline(offlineRoot);

const root = document.querySelector<HTMLElement>("#app");
if (!root) throw new Error("Writing mount is missing.");
const repository = new BrowserWritingRepository();
const ports = {
  id: () => crypto.randomUUID(),
  now: () => new Date().toISOString(),
};
let cleanup = () => {};
let currentWorkspace: EditingWorkspace | undefined;
let currentView: WritingView | undefined;
async function openWorkspace(root: HTMLElement): Promise<void> {
  cleanup();
  const workspace = await EditingWorkspace.open(repository, ports);
  const pictures = new BrowserPictureLibrary();
  const view = mountWritingView(
    root,
    workspace,
    {
      download: downloadRecovery,
      navigate: (href) => location.assign(href),
    },
    pictures,
  );
  currentWorkspace = workspace;
  currentView = view;
  const unwatch = watchWritingChanges(WRITING_DATABASE_NAME, () => {
    void workspace.refresh();
  });
  const unprotect = protectWritingLifecycle(workspace, view);
  cleanup = () => {
    unwatch();
    unprotect();
    view.dispose();
    pictures.dispose();
  };
}

async function start(root: HTMLElement): Promise<void> {
  try {
    const opened = openWritingBook(await repository.load());
    if (opened.kind === "empty") {
      mountOnboardingView(root, {
        today: reportingDate(
          ports.now(),
          Intl.DateTimeFormat().resolvedOptions().timeZone,
        ),
        draft: loadOnboardingDraft(),
        remember: saveOnboardingDraft,
        create: async (input) => {
          await repository.create(
            createStartingBook(
              input,
              Intl.DateTimeFormat().resolvedOptions().timeZone,
              ports,
            ),
          );
          clearOnboardingDraft();
          await start(root);
        },
      });
    } else if (opened.kind === "recovery") {
      root.innerHTML = `<h1>Your stored book needs recovery</h1><p>This version cannot safely edit the stored content. It has been preserved. Download a recovery copy and use a compatible version of the app.</p><button>Download recovery copy</button>`;
      root
        .querySelector("button")
        ?.addEventListener("click", () =>
          downloadRecovery(JSON.stringify(opened.raw, null, 2)),
        );
    } else {
      await openWorkspace(root);
    }
  } catch {
    root.innerHTML = `<h1>Could not open your book</h1><p role="alert">Browser storage is unavailable. Your stored data has not been replaced. Check browser storage permissions and reload to retry.</p><button>Retry opening</button>`;
    root.querySelector("button")?.addEventListener("click", () => {
      void start(root);
    });
  }
}
void start(root);
const backupRoot = document.querySelector<HTMLElement>("#backup");
if (!backupRoot) throw new Error("Backup mount is missing.");
mountBackupView(backupRoot, {
  repository: new BrowserBackupRepository(),
  download: downloadBackup,
  prepare: async () => {
    if (!currentWorkspace) return;
    await currentWorkspace.session.flush();
    if (currentView?.hasUnsafeWork())
      throw new Error(
        "Save or download your unsaved draft before restoring or making a full backup.",
      );
  },
  replace: async (action) => {
    await currentWorkspace?.session.flush();
    if (currentView?.hasUnsafeWork())
      throw new Error(
        "Save or download your unsaved draft before restoring. Your draft remains available in the editor.",
      );
    // Prevent new input between the safety snapshot and handoff, including on
    // a fresh installation where Create book would otherwise race the restore.
    root.inert = true;
    try {
      await action();
    } finally {
      root.inert = false;
    }
  },
  restored: async () => {
    cleanup();
    currentWorkspace = undefined;
    currentView = undefined;
    await start(root);
  },
});
