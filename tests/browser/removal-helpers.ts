import type { Page } from "@playwright/test";

/** Every stored row by store, with keys as text and picture bytes omitted. */
export type StoreDump = Record<string, Record<string, unknown>>;

export async function dumpStores(page: Page): Promise<StoreDump> {
  return page.evaluate(async () => {
    const path = "/src/platform/browser/writing-database.ts";
    const {
      WritingDatabase,
    }: typeof import("../../src/platform/browser/writing-database") =
      await import(path);
    const db = new WritingDatabase("the-novel-way-writing");
    try {
      const dump: Record<string, Record<string, unknown>> = {};
      for (const table of db.tables) {
        const rows: Record<string, unknown> = {};
        for (const row of await table.toArray()) {
          const { id, original, display, ...rest } = row as {
            id: unknown;
            original?: ArrayBuffer;
            display?: ArrayBuffer;
          };
          rows[JSON.stringify(id)] =
            original && display
              ? { ...rest, bytes: original.byteLength + display.byteLength }
              : rest;
        }
        dump[table.name] = rows;
      }
      return dump;
    } finally {
      db.close();
    }
  });
}

/** The dump without one entry's own rows, as permanent removal leaves it. */
export function withoutEntry(
  dump: StoreDump,
  entryId: string,
  storageKey: string,
  legacyBookId?: string,
): StoreDump {
  const owned = new Set<string>();
  for (const [key, row] of Object.entries(dump.associations ?? {})) {
    const payload = (row as { payload: { owner: { entryId?: string } } })
      .payload;
    if (payload.owner.entryId === entryId) owned.add(JSON.parse(key));
  }
  const result: StoreDump = {};
  for (const [store, rows] of Object.entries(dump)) {
    result[store] = Object.fromEntries(
      Object.entries(rows).filter(([key]) => {
        const id: unknown = JSON.parse(key);
        if (store === "associations") return !owned.has(id as string);
        if (store === "library") return id !== entryId;
        if (store === "heads" || store === "control") return id !== storageKey;
        if (store === "reading" || store === "print")
          return Array.isArray(id)
            ? id[0] !== entryId
            : legacyBookId === undefined || id !== legacyBookId;
        if (["books", "recovery", "stages"].includes(store))
          return !owned.has(`${store}:${String(id)}`);
        return true;
      }),
    );
  }
  return result;
}

/** Permanently remove an entry through the adapter; the result or error name. */
export async function removeCommand(
  page: Page,
  entryId: string,
  trashedAt: string,
  failBeforeCommit = false,
): Promise<string> {
  return page.evaluate(
    async ({ entryId, trashedAt, failBeforeCommit }) => {
      const path = "/src/platform/browser/book-trash.ts";
      const {
        BrowserBookTrash,
      }: typeof import("../../src/platform/browser/book-trash") = await import(
        path
      );
      const trash = new BrowserBookTrash(undefined, {
        beforeCommit: failBeforeCommit
          ? () => {
              throw new Error("Injected failure");
            }
          : undefined,
      });
      try {
        await trash.remove(entryId, trashedAt);
        return "removed";
      } catch (error) {
        if (!(error instanceof Error)) return "unknown";
        const reason = (error as { reason?: string }).reason;
        return reason ? `${error.name}:${reason}` : error.message;
      } finally {
        trash.close();
      }
    },
    { entryId, trashedAt, failBeforeCommit },
  );
}

/** Pictures storage cleanup would reclaim, far past every grace period. */
export async function reclaimable(page: Page): Promise<number> {
  return page.evaluate(async () => {
    const path = "/src/platform/browser/storage-maintenance.ts";
    const {
      BrowserStorageMaintenance,
    }: typeof import("../../src/platform/browser/storage-maintenance") =
      await import(path);
    const maintenance = new BrowserStorageMaintenance();
    try {
      return (await maintenance.unusedPictures("2099-01-01T00:00:00.000Z"))
        .count;
    } finally {
      maintenance.close();
    }
  });
}
