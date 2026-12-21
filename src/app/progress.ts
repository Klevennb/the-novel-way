import { mountProgressView } from "../features/progress";
import { bindBookLinks, entryId, openBookPage } from "./book-page";
import { mountOffline } from "./offline";
import "./progress.css";
const root = document.querySelector<HTMLElement>("#progress");
if (!root) throw new Error("Progress mount is missing");
const offline = document.querySelector<HTMLElement>("#offline");
if (offline && import.meta.env.PROD) mountOffline(offline);
const repository = openBookPage(root);
const view = mountProgressView(root, {
  load: () => repository.load(),
  now: () => new Date().toISOString(),
  pages: () =>
    import("./progress-pages").then(({ startPrintPages }) =>
      startPrintPages(repository.load, entryId),
    ),
});
bindBookLinks(root);
let unwatch = repository.watch(() => {
  void view.refresh();
});
addEventListener("pagehide", (event) => {
  unwatch();
  if (!event.persisted) {
    view.dispose();
    repository.close();
  }
});
addEventListener("pageshow", (event) => {
  if (event.persisted) {
    unwatch = repository.watch(() => {
      void view.refresh();
    });
    void view.refresh();
  }
});
