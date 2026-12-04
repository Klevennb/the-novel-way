import Dexie, { type EntityTable } from "dexie";
import { z } from "zod";
import type { EditingControl } from "../../features/book";

export const WRITING_DATABASE_VERSION = 2;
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
  constructor(name: string) {
    super(name);
    this.version(1).stores({ books: "id" });
    // Additive migration: existing book bytes are not rewritten.
    this.version(WRITING_DATABASE_VERSION).stores({
      books: "id",
      control: "id",
    });
  }
  async readControl(): Promise<EditingControl> {
    const row = await this.control.get("active");
    return row
      ? controlSchema.parse(row.payload)
      : { owner: null, generation: 0 };
  }
}
