import { mountBookshelf } from "../features/library";
import { BrowserBookLibrary } from "../platform/browser/book-library";
import { downloadStorageDiagnostic } from "../platform/browser/storage-diagnostic";
import { mountOffline } from "./offline";
import "./bookshelf.css";

const root = document.querySelector<HTMLElement>("#shelf");
if (!root) throw new Error("Missing bookshelf");
const offline = document.querySelector<HTMLElement>("#offline");
if (offline && import.meta.env.PROD) mountOffline(offline);
const refresh = mountBookshelf(root, {
  async list() {
    const library = new BrowserBookLibrary();
    try {
      return await library.shelf();
    } finally {
      library.close();
    }
  },
  diagnostic: downloadStorageDiagnostic,
});
window.addEventListener("pageshow", (event) => {
  if (event.persisted) void refresh();
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") void refresh();
});
