import { mountBookshelf, mountNovelImport } from "../features/library";
import { BrowserNovelImport } from "../platform/browser/novel-import";
import { BrowserBookLibrary } from "../platform/browser/book-library";
import { BrowserBookTrash } from "../platform/browser/book-trash";
import { browserOwnerPresence } from "../platform/browser/owner-presence";
import { BrowserPictureLibrary } from "../platform/browser/picture-library";
import { downloadStorageDiagnostic } from "../platform/browser/storage-diagnostic";
import { WRITING_DATABASE_NAME } from "../platform/browser/writing-database";
import { watchWritingChanges } from "../platform/browser/writing-signals";
import { mountOffline } from "./offline";
import "./bookshelf.css";

const shelf = document.querySelector<HTMLElement>("#shelf");
const search = document.querySelector<HTMLInputElement>("#shelf-search");
const status = document.querySelector<HTMLElement>("#shelf-status");
const notice = document.querySelector<HTMLElement>("#shelf-notice");
if (!shelf || !search || !status || !notice)
  throw new Error("Missing bookshelf");
const offline = document.querySelector<HTMLElement>("#offline");
if (offline && import.meta.env.PROD) mountOffline(offline);
const covers = new BrowserPictureLibrary();
window.addEventListener("pagehide", (event) => {
  if (!event.persisted) covers.dispose();
});
async function withTrash(command: (trash: BrowserBookTrash) => Promise<void>) {
  const trash = new BrowserBookTrash(undefined, {
    presence: browserOwnerPresence,
  });
  try {
    await command(trash);
  } finally {
    trash.close();
  }
}
const refresh = mountBookshelf(
  { shelf, search, status, notice },
  {
    async list() {
      const library = new BrowserBookLibrary();
      try {
        return await library.shelf();
      } finally {
        library.close();
      }
    },
    diagnostic: downloadStorageDiagnostic,
    displayCover: (id) => covers.display(id),
    trash: (id) => withTrash((trash) => trash.moveToTrash(id)),
    restore: (id) => withTrash((trash) => trash.restore(id)),
  },
);
const trigger = document.querySelector<HTMLButtonElement>("#import-novel");
const dialog = document.querySelector<HTMLDialogElement>("#import-dialog");
if (!trigger || !dialog) throw new Error("Missing import controls");
mountNovelImport(trigger, dialog, new BrowserNovelImport(), () => {
  search.value = "";
  search.dispatchEvent(new Event("input"));
  void refresh();
});
// Committed saves and creations in other tabs, with polling as a fallback.
watchWritingChanges(WRITING_DATABASE_NAME, () => void refresh());
window.addEventListener("pageshow", (event) => {
  if (event.persisted) void refresh();
});
