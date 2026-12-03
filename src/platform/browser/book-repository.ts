import type {
  BookRepository,
  BookSnapshot,
  Head,
  SavedBook,
} from "../../features/book";
import { BookDatabase, type Dataset } from "./book-database";
import { validateSnapshot } from "./snapshot-validation";

export type WritePoint =
  | "after-document"
  | "after-notes"
  | "after-activity"
  | "after-assets"
  | "before-handoff"
  | "after-handoff";
export interface RepositoryOptions {
  fault?: (point: WritePoint) => void;
  capacityBytes?: number;
}

export class BrowserBookRepository implements BookRepository {
  private readonly db: BookDatabase;
  constructor(
    name: string,
    private readonly options: RepositoryOptions = {},
  ) {
    this.db = new BookDatabase(name);
  }

  private admit(raw: unknown): BookSnapshot {
    const snapshot = validateSnapshot(raw);
    const metadata = JSON.stringify({
      ...snapshot,
      assets: snapshot.assets.map((asset) => ({
        id: asset.id,
        size: asset.bytes.size,
      })),
    });
    const bytes =
      new TextEncoder().encode(metadata).byteLength +
      snapshot.assets.reduce((sum, asset) => sum + asset.bytes.size, 0);
    if (
      this.options.capacityBytes !== undefined &&
      bytes > this.options.capacityBytes
    )
      throw new DOMException(
        "The incoming snapshot exceeds the admitted capacity. The original book is unchanged.",
        "QuotaExceededError",
      );
    return snapshot;
  }

  private async write(dataset: Dataset, snapshot: BookSnapshot): Promise<void> {
    await this.db.datasets.put(dataset);
    await this.db.documents.put({ id: dataset.id, content: snapshot.document });
    this.options.fault?.("after-document");
    await this.db.notes.put({ id: dataset.id, items: snapshot.notes });
    this.options.fault?.("after-notes");
    await this.db.activity.put({ id: dataset.id, items: snapshot.activity });
    this.options.fault?.("after-activity");
    await this.db.assets.put({ id: dataset.id, items: snapshot.assets });
    this.options.fault?.("after-assets");
  }

  async create(raw: BookSnapshot): Promise<Head> {
    const snapshot = this.admit(raw);
    const id = crypto.randomUUID();
    await this.db.transaction("rw", this.db.tables, async () => {
      if (await this.db.heads.get("active"))
        throw new Error("An active book already exists.");
      await this.write(
        {
          id,
          bookId: snapshot.bookId,
          title: snapshot.title,
          revision: 0,
          status: "active",
        },
        snapshot,
      );
      await this.db.heads.put({ id: "active", datasetId: id });
    });
    return { datasetId: id, revision: 0 };
  }

  private async active(): Promise<Dataset> {
    const pointer = await this.db.heads.get("active");
    const dataset = pointer
      ? await this.db.datasets.get(pointer.datasetId)
      : undefined;
    if (!dataset) throw new Error("No active book is available.");
    return dataset;
  }

  private async snapshot(dataset: Dataset): Promise<BookSnapshot> {
    const [document, notes, activity, assets] = await Promise.all([
      this.db.documents.get(dataset.id),
      this.db.notes.get(dataset.id),
      this.db.activity.get(dataset.id),
      this.db.assets.get(dataset.id),
    ]);
    return validateSnapshot({
      bookId: dataset.bookId,
      title: dataset.title,
      document: document?.content,
      notes: notes?.items,
      activity: activity?.items,
      assets: assets?.items,
    });
  }

  async read(): Promise<SavedBook> {
    return this.db.transaction("r", this.db.tables, async () => {
      const dataset = await this.active();
      return {
        datasetId: dataset.id,
        revision: dataset.revision,
        snapshot: await this.snapshot(dataset),
      };
    });
  }

  async save(expected: Head, raw: BookSnapshot): Promise<Head> {
    const snapshot = this.admit(raw);
    return this.db.transaction("rw", this.db.tables, async () => {
      const dataset = await this.active();
      if (
        dataset.id !== expected.datasetId ||
        dataset.revision !== expected.revision
      )
        throw new Error("Revision conflict: the saved book changed.");
      if (snapshot.bookId !== dataset.bookId)
        throw new Error("Saving cannot replace a different book.");
      const revision = dataset.revision + 1;
      await this.write(
        { ...dataset, title: snapshot.title, revision },
        snapshot,
      );
      return { datasetId: dataset.id, revision };
    });
  }

  async stageRestore(raw: BookSnapshot, expected: Head): Promise<string> {
    const snapshot = this.admit(raw);
    const id = crypto.randomUUID();
    await this.db.transaction("rw", this.db.tables, async () => {
      const current = await this.active();
      if (
        current.id !== expected.datasetId ||
        current.revision !== expected.revision
      )
        throw new Error(
          "Revision conflict: preserve the latest book before staging.",
        );
      await this.write(
        {
          id,
          bookId: snapshot.bookId,
          title: snapshot.title,
          revision: 0,
          status: "staged",
          basedOn: expected,
        },
        snapshot,
      );
    });
    return id;
  }

  async activateRestore(stagedId: string): Promise<Head> {
    return this.db.transaction("rw", this.db.tables, async () => {
      const current = await this.active();
      const staged = await this.db.datasets.get(stagedId);
      if (!staged || staged.status !== "staged")
        throw new Error("No staged restore candidate is available.");
      if (
        staged.basedOn?.datasetId !== current.id ||
        staged.basedOn.revision !== current.revision
      )
        throw new Error(
          "Revision conflict: the book changed while restoration was staged.",
        );
      await this.snapshot(staged);
      this.options.fault?.("before-handoff");
      await this.db.datasets.put({ ...current, status: "retained" });
      await this.db.datasets.put({ ...staged, status: "active" });
      await this.db.heads.put({ id: "active", datasetId: staged.id });
      this.options.fault?.("after-handoff");
      return { datasetId: staged.id, revision: staged.revision };
    });
  }

  async readDataset(id: string): Promise<SavedBook> {
    return this.db.transaction("r", this.db.tables, async () => {
      const dataset = await this.db.datasets.get(id);
      if (!dataset) throw new Error("Dataset is unavailable.");
      return {
        datasetId: id,
        revision: dataset.revision,
        snapshot: await this.snapshot(dataset),
      };
    });
  }

  async recoveryCandidates(): Promise<SavedBook[]> {
    return this.db.transaction("r", this.db.tables, async () => {
      const candidates = await this.db.datasets
        .where("status")
        .equals("staged")
        .toArray();
      return Promise.all(
        candidates.map((dataset) => this.readDataset(dataset.id)),
      );
    });
  }

  close(): void {
    this.db.close();
  }
  async destroy(): Promise<void> {
    await this.db.delete();
  }
}
