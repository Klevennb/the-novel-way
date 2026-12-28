import type { AssetMetadata, PictureLibrary } from "../../features/media";
import { preparePicture } from "./picture-processing";
import { WritingDatabase, WRITING_DATABASE_NAME } from "./writing-database";
import { BookContext } from "./book-context";

type Shown = { url: string; width: number; height: number };

/**
 * Stores pictures beside the writing database and shows them from local
 * object URLs. A picture is committed in its own transaction before any
 * manuscript refers to it, so failures never change the book.
 */
export class BrowserPictureLibrary implements PictureLibrary {
  private readonly db: WritingDatabase;
  private readonly context: BookContext;
  private readonly shown = new Map<string, Promise<Shown | undefined>>();
  private readonly urls = new Set<string>();
  constructor(name = WRITING_DATABASE_NAME, entryId?: string) {
    this.db = new WritingDatabase(name);
    this.context = new BookContext(this.db, entryId);
  }

  async add(file: Blob, name: string): Promise<AssetMetadata> {
    const asset = await preparePicture(
      file,
      name,
      crypto.randomUUID(),
      new Date().toISOString(),
    );
    await this.db.transaction("rw", this.db.tables, async () => {
      await this.context.entry();
      await this.db.addAssets([asset]);
    });
    return asset.metadata;
  }

  display(assetId: string): Promise<Shown | undefined> {
    const cached = this.shown.get(assetId);
    if (cached) return cached;
    const loading = this.load(assetId);
    this.shown.set(assetId, loading);
    // Only successful loads are cached: a restore may supply a missing file.
    void loading.then(
      (shown) => {
        if (!shown) this.shown.delete(assetId);
      },
      () => this.shown.delete(assetId),
    );
    return loading;
  }

  private async load(assetId: string): Promise<Shown | undefined> {
    const asset = await this.db.readAsset(assetId);
    if (!asset) return undefined;
    const url = URL.createObjectURL(
      new Blob([asset.display], { type: asset.metadata.display.mediaType }),
    );
    this.urls.add(url);
    return {
      url,
      width: asset.metadata.display.width,
      height: asset.metadata.display.height,
    };
  }

  /**
   * A picture's display rendition, as beta readers receive it; undefined
   * when this browser does not hold it.
   */
  async displayFile(assetId: string): Promise<
    | {
        mediaType: "image/jpeg" | "image/png";
        width: number;
        height: number;
        bytes: Uint8Array;
      }
    | undefined
  > {
    const asset = await this.db.readAsset(assetId);
    if (!asset) return undefined;
    const { display } = asset.metadata;
    return {
      mediaType: display.mediaType,
      width: display.width,
      height: display.height,
      bytes: asset.display,
    };
  }

  dispose(): void {
    for (const url of this.urls) URL.revokeObjectURL(url);
    this.urls.clear();
    this.shown.clear();
    this.db.close();
  }
}
