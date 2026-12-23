import { openWritingBook, type SavedWritingBook } from "../book";
import { printManuscript, printPictureIds } from "./print-content";
import { MissingCitationError } from "./print-notes";
import {
  buildPrintInput,
  printKey,
  MissingPrintPictureError,
  type PrintPicture,
} from "./print-input";
import {
  copyPrintLayout,
  openPrintLayout,
  printLayoutSchema,
  type PrintLayout,
  type PrintLayoutStore,
} from "./print-layout";
import { PRINT_COALESCE_MS, type PrintService } from "./print-service";

/** Display copies of stored pictures; unavailable or damaged ones are absent. */
export interface PrintPictureSource {
  read(ids: readonly string[]): Promise<Map<string, PrintPicture>>;
}
export interface PrintWorkspacePorts {
  /** The saved book, unvalidated; null when there is none. */
  load(): Promise<unknown>;
  layouts: PrintLayoutStore;
  pictures: PrintPictureSource;
  service: PrintService;
}
export type PrintBookState =
  | { kind: "loading" }
  | { kind: "none" }
  | { kind: "unreadable" }
  | { kind: "ready"; bookId: string; title: string; revision: number };
export type LayoutSaveStatus = "saved" | "saving" | "failed";

/**
 * Keeps the print service supplied with the current book and print layout.
 * It only reads the book: it never claims editing control or saves it, so
 * printing can run beside the writing tab. Layout changes are stored apart
 * from the book and never alter manuscript text.
 */
export class PrintWorkspace {
  book: PrintBookState = { kind: "loading" };
  layout: PrintLayout = openPrintLayout(undefined).layout;
  /** Stored layout was present but invalid, so defaults are in use. */
  layoutUnreadable = false;
  saveStatus: LayoutSaveStatus = "saved";
  private refreshes = 0;
  /**
   * The book revision and layout most recently asked for. A refresh that
   * finds the same inputs does nothing; one with different inputs makes any
   * slower request for the old inputs drop out.
   */
  private requested: string | undefined;
  private listeners = new Set<() => void>();

  constructor(private readonly ports: PrintWorkspacePorts) {}

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  private notify(): void {
    for (const listener of this.listeners) listener();
  }

  /**
   * Reload the saved book and ask for its PDF. Overlapping refreshes are
   * ordered: only the latest one requests anything.
   */
  async refresh(delay = PRINT_COALESCE_MS, readLayout = false): Promise<void> {
    const refresh = ++this.refreshes;
    try {
      await this.refreshBook(refresh, delay, readLayout);
    } catch (error) {
      if (refresh !== this.refreshes) return;
      console.error(
        "Print could not open the selected book.",
        error instanceof Error ? error.name : "Unknown error",
      );
      this.book = { kind: "unreadable" };
      this.requested = undefined;
      this.ports.service.unavailable(
        "The selected book could not be opened. Stored data is preserved. Check the book link and browser storage, then reload.",
      );
      this.notify();
    }
  }

  private async refreshBook(
    refresh: number,
    delay: number,
    readLayout: boolean,
  ) {
    const opened = openWritingBook(await this.ports.load());
    if (refresh !== this.refreshes) return;
    if (opened.kind !== "editable") {
      this.book = { kind: opened.kind === "empty" ? "none" : "unreadable" };
      this.requested = undefined;
      this.ports.service.unavailable(
        opened.kind === "empty"
          ? "There is no book in this browser yet. Start one in the writing app."
          : "The saved book could not be read, so no PDF can be made. Open the writing app to recover it.",
      );
      this.notify();
      return;
    }
    const { book, revision } = opened.saved;
    if (
      this.book.kind !== "ready" ||
      this.book.bookId !== book.id ||
      (readLayout && this.saveStatus === "saved")
    ) {
      const stored = openPrintLayout(await this.ports.layouts.load(book.id));
      if (refresh !== this.refreshes) return;
      this.layout = stored.layout;
      this.layoutUnreadable = stored.kind === "unreadable";
    }
    this.book = { kind: "ready", bookId: book.id, title: book.title, revision };
    this.notify();
    const signature = JSON.stringify([book.id, revision, this.layout]);
    if (signature === this.requested) return;
    this.requested = signature;
    await this.request(signature, opened.saved, delay);
  }

  /** Store a new layout and ask for its PDF; text is never changed. */
  async setLayout(raw: PrintLayout): Promise<void> {
    const layout = printLayoutSchema.parse(raw);
    if (this.book.kind !== "ready") return;
    this.layout = copyPrintLayout(layout);
    this.saveStatus = "saving";
    this.notify();
    const bookId = this.book.bookId;
    try {
      await this.ports.layouts.save(bookId, layout);
      if (JSON.stringify(this.layout) === JSON.stringify(layout)) {
        this.saveStatus = "saved";
        this.layoutUnreadable = false;
      }
    } catch (error) {
      console.error("Print layout could not be saved.", error);
      this.saveStatus = "failed";
    }
    this.notify();
    await this.refresh();
  }

  private async request(
    signature: string,
    saved: SavedWritingBook,
    delay: number,
  ): Promise<void> {
    const { service } = this.ports;
    let manuscript;
    try {
      manuscript = printManuscript(saved.book);
    } catch (error) {
      if (!(error instanceof MissingCitationError)) throw error;
      // Nothing to retry: the book must change, and its save refreshes us.
      service.unavailable(error.message);
      return;
    }
    if (!manuscript) {
      service.unavailable(
        "The book has no chapters to print. Add a chapter in the writing app.",
      );
      return;
    }
    try {
      const pictures = await this.ports.pictures.read(
        printPictureIds(manuscript),
      );
      const input = buildPrintInput(manuscript, pictures, this.layout);
      const key = await printKey(input);
      if (signature !== this.requested) return;
      service.request(key, input, { revision: saved.revision }, delay);
    } catch (error) {
      if (signature !== this.requested) return;
      // Ask again on the next refresh: a restore may supply the picture.
      this.requested = undefined;
      if (!(error instanceof MissingPrintPictureError))
        console.error("Print input could not be prepared.", error);
      service.unavailable(
        error instanceof MissingPrintPictureError
          ? error.message
          : "The book's pictures could not be read, so no PDF was made. Reload the page to try again.",
      );
    }
  }
}
