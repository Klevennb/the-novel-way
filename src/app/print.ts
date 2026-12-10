import {
  generatePdf,
  mountPrintView,
  PrintService,
  PrintWorkspace,
} from "../features/print";
import {
  BrowserWritingRepository,
  WRITING_DATABASE_NAME,
} from "../platform/browser/writing-repository";
import {
  BrowserPrintLayoutStore,
  BrowserPrintPictures,
} from "../platform/browser/print-store";
import { downloadPdf } from "../platform/browser/pdf-download";
import { watchWritingChanges } from "../platform/browser/writing-signals";
import { mountOffline } from "./offline";
import "./print.css";

const offlineRoot = document.querySelector<HTMLElement>("#offline");
if (offlineRoot && import.meta.env.PROD) mountOffline(offlineRoot);

const root = document.querySelector<HTMLElement>("#print");
if (!root) throw new Error("Mount is missing: #print");
// Printing only loads the book: it never claims editing control or saves it,
// and PDFs are made in a worker, away from this page and the writing tab.
const books = new BrowserWritingRepository();
const service = new PrintService(
  generatePdf,
  {
    set: (run, delay) => setTimeout(run, delay),
    clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  },
  () => new Date().toISOString(),
);
const workspace = new PrintWorkspace({
  load: () => books.load(),
  layouts: new BrowserPrintLayoutStore(),
  pictures: new BrowserPrintPictures(),
  service,
});
mountPrintView(root, { workspace, service, download: downloadPdf });
void workspace.refresh(0);
watchWritingChanges(WRITING_DATABASE_NAME, () => {
  void workspace.refresh();
});
