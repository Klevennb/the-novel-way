import { generatePdf, PrintService, PrintWorkspace } from "../features/print";
import {
  BrowserPrintLayoutStore,
  BrowserPrintPictures,
} from "../platform/browser/print-store";
import { downloadPdf } from "../platform/browser/pdf-download";
import "pdfjs-dist/web/pdf_viewer.css";
import { mountScrollingReader } from "../features/reader";
import {
  BrowserWritingRepository,
  WRITING_DATABASE_NAME,
} from "../platform/browser/writing-repository";
import { BrowserPictureLibrary } from "../platform/browser/picture-library";
import { BrowserReadingStore } from "../platform/browser/reading-store";
import { watchWritingChanges } from "../platform/browser/writing-signals";
import { mountOffline } from "./offline";
import "./reader.css";

const offlineRoot = document.querySelector<HTMLElement>("#offline");
if (offlineRoot && import.meta.env.PROD) mountOffline(offlineRoot);

const root = document.querySelector<HTMLElement>("#reader");
if (!root) throw new Error("Mount is missing: #reader");
// Reading only loads the book: it never claims editing control or saves it.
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
const reader = mountScrollingReader(root, {
  load: () => books.load(),
  store: new BrowserReadingStore(),
  fixed: {
    service,
    workspace,
    download: (bytes) => downloadPdf(bytes, "manuscript.pdf"),
  },
  pictures: new BrowserPictureLibrary(),
  navigate: (href) => location.assign(href),
});
watchWritingChanges(WRITING_DATABASE_NAME, () => {
  void reader.refresh();
});
const remember = () => {
  void reader.flush();
};
addEventListener("pagehide", remember);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") remember();
});
