import { mountBetaReadingView } from "../features/beta-reading";
import { BrowserPictureLibrary } from "../platform/browser/picture-library";
import { bindBookLinks, entryId, openBookPage } from "./book-page";
import { mountOffline } from "./offline";
import "./beta-reading.css";

const offline = document.querySelector<HTMLElement>("#offline");
if (offline && import.meta.env.PROD) mountOffline(offline);
const root = document.querySelector<HTMLElement>("#beta-reading");
if (!root) throw new Error("Mount is missing: #beta-reading");

// Cancelling returns to the view that opened the workflow, for the same book.
const origin =
  new URLSearchParams(location.search).get("from") === "reader"
    ? "/reader.html"
    : "/writing.html";
function originHref() {
  const url = new URL(origin, location.origin);
  if (entryId !== undefined) url.searchParams.set("entry", entryId);
  return url.href;
}

// Preparing a round only loads the book: it never claims editing control.
const books = openBookPage(root);
const pictures = new BrowserPictureLibrary(undefined, entryId);
const view = mountBetaReadingView(root, {
  load: () => books.load(),
  pictures,
  cancel: () => location.assign(originHref()),
});
bindBookLinks(root);
let unwatch = books.watch(() => {
  void view.refresh();
});
addEventListener("pagehide", (event) => {
  unwatch();
  if (!event.persisted) {
    pictures.dispose();
    books.close();
  }
});
addEventListener("pageshow", (event) => {
  if (!event.persisted) return;
  unwatch = books.watch(() => {
    void view.refresh();
  });
  void view.refresh();
});
