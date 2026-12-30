import { mountTrashView } from "../features/library";
import { BrowserBookTrash } from "../platform/browser/book-trash";
import { browserOwnerPresence } from "../platform/browser/owner-presence";
import { downloadStorageDiagnostic } from "../platform/browser/storage-diagnostic";
import { WRITING_DATABASE_NAME } from "../platform/browser/writing-database";
import { watchWritingChanges } from "../platform/browser/writing-signals";
import { mountOffline } from "./offline";
import "./bookshelf.css";

const list = document.querySelector<HTMLElement>("#trash");
const notice = document.querySelector<HTMLElement>("#trash-notice");
if (!list || !notice) throw new Error("Missing book Trash");
const offline = document.querySelector<HTMLElement>("#offline");
if (offline && import.meta.env.PROD) mountOffline(offline);

async function withTrash<T>(command: (trash: BrowserBookTrash) => Promise<T>) {
  const trash = new BrowserBookTrash(undefined, {
    presence: browserOwnerPresence,
  });
  try {
    return await command(trash);
  } finally {
    trash.close();
  }
}
const refresh = mountTrashView(list, notice, {
  list: () => withTrash((trash) => trash.list()),
  restore: (id) => withTrash((trash) => trash.restore(id)),
  remove: (id, trashedAt) => withTrash((trash) => trash.remove(id, trashedAt)),
  now: () => new Date().toISOString(),
  diagnostic: downloadStorageDiagnostic,
});
// Trash and restore commands in other tabs, with polling as a fallback.
watchWritingChanges(WRITING_DATABASE_NAME, () => void refresh());
window.addEventListener("pageshow", (event) => {
  if (event.persisted) void refresh();
});
