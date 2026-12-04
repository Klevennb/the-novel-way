import Dexie, { type EntityTable } from "dexie";
import { z } from "zod";
import type { EditingControl } from "../../features/book";

export const WRITING_DATABASE_VERSION = 3;
export const WRITING_DATABASE_NAME = "the-novel-way-writing";
export const controlSchema: z.ZodType<EditingControl> = z.strictObject({
  owner: z.string().min(1).nullable(),
  generation: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
});
export const expectationSchema = z.strictObject({
  revision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  control: controlSchema,
});
export class WritingDatabase extends Dexie {
  declare books: EntityTable<{ id: string; payload: unknown }, "id">;
  declare control: EntityTable<{ id: string; payload: EditingControl }, "id">;
  declare heads: EntityTable<{ id: string; datasetId: string }, "id">;
  declare recovery: EntityTable<{ id: string; payload: unknown }, "id">;
  declare stages: EntityTable<{ id: string; payload: unknown }, "id">;
  constructor(name: string) {
    super(name);
    this.version(1).stores({ books: "id" });
    // Additive migration: existing book bytes are not rewritten.
    this.version(2).stores({
      books: "id",
      control: "id",
    });
    this.version(WRITING_DATABASE_VERSION)
      .stores({
        books: "id",
        control: "id",
        heads: "id",
        recovery: "id",
        stages: "id",
      })
      .upgrade(async (transaction) => {
        // Preserve the original row byte-for-byte; only add a pointer.
        if (await transaction.table("books").get("active"))
          await transaction
            .table("heads")
            .put({ id: "active", datasetId: "active" });
      });
  }
  async activeId(): Promise<string | null> {
    const head = await this.heads.get("active");
    return head
      ? z
          .strictObject({
            id: z.literal("active"),
            datasetId: z.string().min(1),
          })
          .parse(head).datasetId
      : null;
  }
  async readActive(): Promise<unknown> {
    const id = await this.activeId();
    if (id === null) return null;
    const row = await this.books.get(id);
    if (!row)
      throw new Error(
        "The active book is missing. Stored records have been preserved.",
      );
    return row.payload;
  }
  async writeActive(payload: unknown): Promise<void> {
    const id = await this.activeId();
    if (id === null) throw new Error("No active book is available.");
    await this.books.put({ id, payload });
  }
  async readControl(): Promise<EditingControl> {
    const row = await this.control.get("active");
    return row
      ? controlSchema.parse(row.payload)
      : { owner: null, generation: 0 };
  }
}
