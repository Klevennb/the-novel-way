import {
  savedWritingBookSchema,
  orderedChapters,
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
export {
  WRITING_DATABASE_NAME,
  WRITING_DATABASE_VERSION,
} from "./writing-database";

// A single snapshot row makes content, activity, metadata and revision atomic.
// This database is separate from disposable phase-0 experiment databases.
export class BrowserWritingRepository implements ControlledWritingRepository {
  private readonly db: WritingDatabase;
  readonly ownerId = crypto.randomUUID();
  private generation?: number;
  constructor(
    name = WRITING_DATABASE_NAME,
    private readonly afterWrite?: () => void,
  ) {
    this.db = new WritingDatabase(name);
  }
  async load(): Promise<unknown> {
    return this.db.transaction("r", this.db.heads, this.db.books, () =>
      this.db.readActive(),
    );
  }
  async create(book: WritingBook): Promise<SavedWritingBook> {
    const saved = this.validate({ revision: 0, book });
    if (
      saved.book.activity.length ||
      orderedChapters(saved.book).some((chapter) =>
        chapter.document.blocks.some(
          (block) => block.kind !== "paragraph" || block.runs.length,
        ),
      )
    )
      throw new Error("A new book must start with an empty chapter.");
    const result = await this.db.transaction("rw", this.db.tables, async () => {
      if (await this.db.activeId())
        throw new Error(
          "A book already exists. Reopen it to continue writing.",
        );
      await this.db.books.add({ id: "active", payload: saved });
      await this.db.heads.add({ id: "active", datasetId: "active" });
      await this.db.control.put({
        id: "active",
        payload: { owner: this.ownerId, generation: 1 },
      });
      this.afterWrite?.();
      return saved;
    });
    this.generation = 1;
    publishWritingChange(this.db.name);
    return result;
  }
  async save(
    expectedRevision: number,
    book: WritingBook,
  ): Promise<SavedWritingBook> {
    const incoming = this.validate({ revision: expectedRevision + 1, book });
    const candidate = incoming.book;
    const generation = this.generation;
    const result = await this.db.transaction("rw", this.db.tables, async () => {
      const current = this.validate(await this.load());
      const control = await this.db.readControl();
      if (control.owner !== this.ownerId || control.generation !== generation)
        throw new WritingConflictError("ownership", current);
      if (JSON.stringify(current.book) === JSON.stringify(candidate))
        return current;
      if (current.revision !== expectedRevision)
        throw new WritingConflictError("revision", current);
      if (
        candidate.id !== current.book.id ||
        candidate.chapter.id !== current.book.chapter.id ||
        candidate.reportingTimeZone !== current.book.reportingTimeZone ||
        candidate.createdAt !== current.book.createdAt ||
        JSON.stringify(
          orderedChapters(candidate).map((chapter) => chapter.id),
        ) !==
          JSON.stringify(
            orderedChapters(current.book).map((chapter) => chapter.id),
          ) ||
        JSON.stringify(candidate.groups) !== JSON.stringify(current.book.groups)
      )
        throw new Error(
          "Book identity and reporting timezone cannot change during writing.",
        );
      const unchangedManuscript =
        JSON.stringify(
          orderedChapters(candidate).map((chapter) => chapter.document),
        ) ===
        JSON.stringify(
          orderedChapters(current.book).map((chapter) => chapter.document),
        );
      const unchangedActivity =
        JSON.stringify(candidate.activity) ===
        JSON.stringify(current.book.activity);
      if (
        !(unchangedManuscript && unchangedActivity) &&
        (candidate.activity.length !== current.book.activity.length + 1 ||
          JSON.stringify(candidate.activity.slice(0, -1)) !==
            JSON.stringify(current.book.activity))
      )
        throw new Error(
          "Writing activity must preserve the committed history.",
        );
      await this.db.writeActive(incoming);
      this.afterWrite?.();
      return incoming;
    });
    publishWritingChange(this.db.name);
    return result;
  }
  async inspect(): Promise<WritingObservation> {
    return this.db.transaction("r", this.db.tables, async () => ({
      raw: await this.load(),
      control: await this.db.readControl(),
    }));
  }
  async claim(expected: ControlExpectation): Promise<WritingObservation> {
    const baseline = expectationSchema.parse(expected);
    const result = await this.db.transaction("rw", this.db.tables, async () => {
      const saved = this.validate(await this.load());
      const current = await this.db.readControl();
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
      await this.db.control.put({ id: "active", payload: control });
      return { raw: saved, control };
    });
    this.generation = result.control.generation;
    publishWritingChange(this.db.name);
    return result;
  }
  async release(): Promise<void> {
    const generation = this.generation;
    await this.db.transaction("rw", this.db.control, async () => {
      const control = await this.db.readControl();
      if (control.owner === this.ownerId && control.generation === generation)
        await this.db.control.put({
          id: "active",
          payload: { ...control, owner: null },
        });
    });
    this.generation = undefined;
    publishWritingChange(this.db.name);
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
