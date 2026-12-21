import {
  savedWritingBookSchema,
  isNewWritingBook,
  bookAssetIds,
  validateWritingTransition,
  type SavedWritingBook,
  type WritingBook,
  WritingConflictError,
  type ControlledWritingRepository,
  type ControlExpectation,
  type WritingObservation,
} from "../../features/book";
import {
  WritingDatabase,
  WRITING_DATABASE_NAME,
  expectationSchema,
} from "./writing-database";
import { publishWritingChange } from "./writing-signals";
import { LIBRARY_ENTRY_VERSION } from "../../features/library";
import { associate, registerSlot } from "./library-records";
import { BookContext, type BookSelection } from "./book-context";
import { writeCatalogSummary } from "./catalog-summary";
export {
  WRITING_DATABASE_NAME,
  WRITING_DATABASE_VERSION,
} from "./writing-database";

// A single snapshot row makes content, activity, metadata and revision atomic.
// This database is separate from disposable phase-0 experiment databases.
export class BrowserWritingRepository implements ControlledWritingRepository {
  private readonly db: WritingDatabase;
  readonly context: BookContext;
  readonly ownerId = crypto.randomUUID();
  private generation?: number;
  constructor(
    name = WRITING_DATABASE_NAME,
    private readonly afterWrite?: () => void,
    entryId?: BookSelection,
  ) {
    this.db = new WritingDatabase(name);
    this.context = new BookContext(this.db, entryId);
  }
  async hasLibraryEntries() {
    return (await this.db.library.count()) > 0;
  }
  async load(): Promise<unknown> {
    await this.context.prepare();
    return this.db.transaction("r", this.db.tables, async () =>
      this.context.load(),
    );
  }
  async create(book: WritingBook): Promise<SavedWritingBook> {
    return this.createBook(book, false);
  }
  /** A fresh bookshelf setup may add a book even if another tab just created one. */
  async addBook(book: WritingBook): Promise<SavedWritingBook> {
    return this.createBook(book, true);
  }
  private async createBook(
    book: WritingBook,
    additive: boolean,
  ): Promise<SavedWritingBook> {
    const saved = this.validate({ revision: 0, book });
    if (!isNewWritingBook(saved.book))
      throw new Error("A new book must start with an empty chapter.");
    const result = await this.db.transaction("rw", this.db.tables, async () => {
      const additional =
        additive &&
        this.context.entryId === undefined &&
        (await this.hasLibraryEntries());
      if (
        !additional &&
        ((await this.context.entry()) || (await this.db.activeId()))
      )
        throw new Error(
          "A book already exists. Reopen it to continue writing.",
        );
      const key = additional ? crypto.randomUUID() : "active";
      await this.db.books.add({ id: key, payload: saved });
      await this.db.heads.add({ id: key, datasetId: key });
      const control = {
        id: key,
        payload: { owner: this.ownerId, generation: 1 },
      };
      if (additional) await this.db.control.add(control);
      else await this.db.control.put(control);
      const entry = additional
        ? await this.registerAdditional(key, saved.book.id)
        : await registerSlot(this.db.libraryTables, {
            origin: "created",
            now: new Date().toISOString(),
            newId: () => crypto.randomUUID(),
          });
      if (!entry)
        throw new Error(
          "The new book could not be registered. Nothing was saved.",
        );
      await writeCatalogSummary(this.db, entry, saved, entry.registeredAt);
      this.afterWrite?.();
      return entry;
    });
    this.context.bind(result);
    this.generation = 1;
    publishWritingChange(this.db.name, this.context.entryId);
    return saved;
  }
  private async registerAdditional(id: string, bookId: string) {
    const entry = {
      version: LIBRARY_ENTRY_VERSION,
      id,
      storageKey: id,
      bookId,
      registeredAt: new Date().toISOString(),
      origin: "created",
      trashedAt: null,
    } as const;
    await this.db.library.add({ id, payload: entry });
    await associate(this.db.libraryTables, "books", id, {
      kind: "entry",
      entryId: id,
    });
    return entry;
  }
  async save(
    expectedRevision: number,
    book: WritingBook,
    editedChapterId?: string,
  ): Promise<SavedWritingBook> {
    const incoming = this.validate({ revision: expectedRevision + 1, book });
    const candidate = incoming.book;
    const generation = this.generation;
    const result = await this.db.transaction("rw", this.db.tables, async () => {
      const current = this.validate(await this.context.load());
      const control = await this.context.control();
      if (control.owner !== this.ownerId || control.generation !== generation)
        throw new WritingConflictError("ownership", current);
      if (JSON.stringify(current.book) === JSON.stringify(candidate))
        return current;
      if (current.revision !== expectedRevision)
        throw new WritingConflictError("revision", current);
      validateWritingTransition(
        current.book,
        candidate,
        new Date().toISOString(),
      );
      // Pictures are stored before they are referenced. Check, in this same
      // transaction, that each newly referenced file is actually present.
      const committed = bookAssetIds(current.book);
      if (
        (
          await this.db.missingAssets(
            [...bookAssetIds(candidate)].filter((id) => !committed.has(id)),
          )
        ).length
      )
        throw new Error(
          "A picture file is missing from this browser's storage, so the change was not saved. Your draft is preserved; download a recovery copy and add the picture again.",
        );
      const head = await this.db.heads.get(await this.context.storageKey());
      const entry = await this.context.entry();
      if (!head || !entry)
        throw new Error(
          "The selected book is missing. Your draft is preserved.",
        );
      await this.db.books.put({ id: head.datasetId, payload: incoming });
      await writeCatalogSummary(
        this.db,
        entry,
        incoming,
        new Date().toISOString(),
      );
      if (editedChapterId)
        await this.db.library.update(entry.id, {
          lastEditedChapterId: editedChapterId,
        });
      this.afterWrite?.();
      return incoming;
    });
    publishWritingChange(this.db.name, this.context.entryId);
    return result;
  }
  private async resumeChapter() {
    const id = this.context.entryId;
    const value = id
      ? (await this.db.library.get(id))?.lastEditedChapterId
      : undefined;
    return typeof value === "string" ? { lastEditedChapterId: value } : {};
  }
  async inspect(): Promise<WritingObservation> {
    await this.context.prepare();
    return this.db.transaction("r", this.db.tables, async () => ({
      raw: await this.context.load(),
      ...(await this.resumeChapter()),
      control: await this.context.control(),
    }));
  }
  async claim(expected: ControlExpectation): Promise<WritingObservation> {
    const baseline = expectationSchema.parse(expected);
    const result = await this.db.transaction("rw", this.db.tables, async () => {
      const saved = this.validate(await this.context.load());
      const current = await this.context.control();
      if (saved.revision !== baseline.revision)
        throw new WritingConflictError("revision", saved);
      if (
        current.owner !== baseline.control.owner ||
        current.generation !== baseline.control.generation
      )
        throw new WritingConflictError("ownership", saved);
      if (current.generation === Number.MAX_SAFE_INTEGER)
        throw new Error(
          "Editing control limit reached. Download a recovery copy before continuing.",
        );
      const control = {
        owner: this.ownerId,
        generation: current.generation + 1,
      };
      await this.db.control.put({
        id: await this.context.storageKey(),
        payload: control,
      });
      return { raw: saved, control, ...(await this.resumeChapter()) };
    });
    this.generation = result.control.generation;
    publishWritingChange(this.db.name, this.context.entryId);
    return result;
  }
  async release(): Promise<void> {
    const generation = this.generation;
    await this.db.transaction("rw", this.db.tables, async () => {
      const control = await this.context.control();
      if (control.owner === this.ownerId && control.generation === generation)
        await this.db.control.put({
          id: await this.context.storageKey(),
          payload: { ...control, owner: null },
        });
    });
    this.generation = undefined;
    publishWritingChange(this.db.name, this.context.entryId);
  }
  private validate(raw: unknown): SavedWritingBook {
    const parsed = savedWritingBookSchema.safeParse(raw);
    if (!parsed.success)
      throw new Error(
        "Stored or incoming content is unsupported. Download a recovery copy; the stored book has been preserved.",
      );
    return parsed.data;
  }
  close(): void {
    this.db.close();
  }
  async destroy(): Promise<void> {
    await this.db.delete();
  }
}
