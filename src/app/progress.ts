import { mountProgressView } from "../features/progress";
import {
  BrowserWritingRepository,
  WRITING_DATABASE_NAME,
} from "../platform/browser/writing-repository";
import { watchWritingChanges } from "../platform/browser/writing-signals";
import { mountOffline } from "./offline";
import "./progress.css";
const root = document.querySelector<HTMLElement>("#progress");
if (!root) throw new Error("Progress mount is missing");
const offline = document.querySelector<HTMLElement>("#offline");
if (offline && import.meta.env.PROD) mountOffline(offline);
const repository = new BrowserWritingRepository();
const view = mountProgressView(root, {
  load: () => repository.load(),
  now: () => new Date().toISOString(),
  pages: () =>
    import("./progress-pages").then(({ startPrintPages }) =>
      startPrintPages(() => repository.load()),
    ),
});
let unwatch = watchWritingChanges(WRITING_DATABASE_NAME, () => {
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
    unwatch = watchWritingChanges(WRITING_DATABASE_NAME, () => {
      void view.refresh();
    });
    void view.refresh();
  }
});
