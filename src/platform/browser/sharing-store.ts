import Dexie, { type EntityTable, type Table } from "dexie";
import { z } from "zod";
import {
  secretSchema,
  type BookBinding,
  type SharingStore,
  type StoredInstallation,
} from "../../features/beta-reading";

/**
 * Sharing credentials live in their own database, never in the writing
 * database. Full backups, book transfers, restore points and the storage
 * diagnostic read only the writing database, so none of them can carry an
 * installation credential or a book grant.
 */
export const SHARING_DATABASE_NAME = "the-novel-way-sharing";
const THIS_INSTALLATION = "this";

const installationSchema: z.ZodType<StoredInstallation> = z.strictObject({
  credential: secretSchema,
  state: z.enum(["pending", "active"]),
  activatedAt: z.iso.datetime().optional(),
});
const bindingSchema: z.ZodType<BookBinding> = z.strictObject({
  entryId: z.string().min(1),
  portableBookId: z.string().min(1),
  bookId: z.uuid(),
  grant: secretSchema,
  source: z.enum(["enabled", "recovered"]),
  state: z.enum(["pending", "active"]),
  keySaved: z.boolean(),
});

class SharingDatabase extends Dexie {
  declare installation: EntityTable<{ id: string; payload: unknown }, "id">;
  declare bindings: Table<
    { entryId: string; portableBookId: string; payload: unknown },
    [string, string]
  >;
  constructor(name: string) {
    super(name);
    this.version(1).stores({
      installation: "id",
      bindings: "[entryId+portableBookId]",
    });
  }
}

function parsed<T>(schema: z.ZodType<T>, payload: unknown, what: string): T {
  const result = schema.safeParse(payload);
  if (!result.success)
    throw new Error(
      `This browser's ${what} for sharing could not be read. It has been kept unchanged; your books are not affected.`,
    );
  return result.data;
}

export class BrowserSharingStore implements SharingStore {
  private readonly db: SharingDatabase;
  constructor(name = SHARING_DATABASE_NAME) {
    this.db = new SharingDatabase(name);
  }
  async installation() {
    const row = await this.db.installation.get(THIS_INSTALLATION);
    return row
      ? parsed(installationSchema, row.payload, "activation")
      : undefined;
  }
  async saveInstallation(installation: StoredInstallation) {
    await this.db.installation.put({
      id: THIS_INSTALLATION,
      payload: installationSchema.parse(installation),
    });
  }
  async clearInstallation() {
    await this.db.installation.delete(THIS_INSTALLATION);
  }
  async binding(entryId: string, portableBookId: string) {
    const row = await this.db.bindings.get([entryId, portableBookId]);
    return row ? parsed(bindingSchema, row.payload, "book access") : undefined;
  }
  claimBinding(binding: BookBinding) {
    return this.db.transaction("rw", this.db.bindings, async () => {
      const key: [string, string] = [binding.entryId, binding.portableBookId];
      if (await this.db.bindings.get(key)) return false;
      await this.db.bindings.add(row(binding));
      return true;
    });
  }
  async saveBinding(binding: BookBinding) {
    await this.db.bindings.put(row(binding));
  }
  releaseBinding(binding: BookBinding) {
    return this.db.transaction("rw", this.db.bindings, async () => {
      const key: [string, string] = [binding.entryId, binding.portableBookId];
      const current = await this.db.bindings.get(key);
      if (!current) return;
      const stored = bindingSchema.safeParse(current.payload);
      if (stored.success && stored.data.bookId === binding.bookId)
        await this.db.bindings.delete(key);
    });
  }
  close() {
    this.db.close();
  }
}

const row = (binding: BookBinding) => ({
  entryId: binding.entryId,
  portableBookId: binding.portableBookId,
  payload: bindingSchema.parse(binding),
});
