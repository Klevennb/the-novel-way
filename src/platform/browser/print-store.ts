import { PresentationStore } from "./presentation-store";
import {
  printLayoutSchema,
  type PrintLayout,
  type PrintLayoutStore,
} from "../../features/print/content";
import type { PrintPicture, PrintPictureSource } from "../../features/print";
import { WritingDatabase, WRITING_DATABASE_NAME } from "./writing-database";

/**
 * Print layout beside the book database. Each write replaces one small row
 * for one book in its own transaction; the book snapshot, its revision and
 * editing control are never touched. Concurrent print tabs follow
 * last-write-wins.
 */
export class BrowserPrintLayoutStore implements PrintLayoutStore {
  private readonly settings: PresentationStore;
  constructor(name = WRITING_DATABASE_NAME, entryId?: string) {
    this.settings = new PresentationStore("print", name, entryId);
  }
  async load(bookId: string): Promise<unknown> {
    return this.settings.load(bookId);
  }
  async save(bookId: string, layout: PrintLayout): Promise<void> {
    const payload = printLayoutSchema.parse(layout);
    await this.settings.save(bookId, payload);
  }
  close(): void {
    this.settings.close();
  }
}

/**
 * The stored display copies print embeds. A picture that is missing, or
 * whose record or bytes fail validation, is left out so printing stops with
 * an explanation instead of embedding something wrong.
 */
export class BrowserPrintPictures implements PrintPictureSource {
  private readonly db: WritingDatabase;
  constructor(name = WRITING_DATABASE_NAME) {
    this.db = new WritingDatabase(name);
  }
  async read(ids: readonly string[]): Promise<Map<string, PrintPicture>> {
    const pictures = new Map<string, PrintPicture>();
    for (const id of ids) {
      try {
        const asset = await this.db.readAsset(id);
        if (!asset) continue;
        const { display } = asset.metadata;
        pictures.set(id, {
          id,
          mediaType: display.mediaType,
          width: display.width,
          height: display.height,
          sha256: display.sha256,
          bytes: asset.display,
        });
      } catch (error) {
        console.error(
          "A stored picture could not be read for printing.",
          error,
        );
      }
    }
    return pictures;
  }
  close(): void {
    this.db.close();
  }
}
