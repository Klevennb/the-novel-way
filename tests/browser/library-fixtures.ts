import type { Page } from "@playwright/test";

type Rows = Record<string, { id: string; [key: string]: unknown }[]>;
export interface NativeDump {
  version: number;
  stores: Rows;
}
interface SavedBook {
  revision: number;
  book: import("../../src/features/book").WritingBook;
}
export interface LegacyLayout {
  current: SavedBook;
  replaced: SavedBook;
}
declare global {
  interface Window {
    libraryTest: {
      /** Create a database 6 layout natively, as the previous build did. */
      seedVersion6(name: string, rows: Rows): Promise<void>;
      /** A database 6 book with replaced, unknown and staged records. */
      seedLegacyLayout(
        name: string,
        options?: { unknownRecord?: boolean },
      ): Promise<LegacyLayout>;
      /** Read every store without requesting a version or writing. */
      dump(name: string): Promise<NativeDump>;
      /** Paths importable from the development server. */
      paths: Record<
        "library" | "writing" | "backup" | "points" | "book",
        string
      >;
    };
  }
}

/** Fixed record IDs in the legacy layout; recovery IDs must be UUIDs. */
export const LEGACY_IDS = {
  pointCurrent: "00000000-0000-4000-8000-000000000001",
  safetyReplaced: "00000000-0000-4000-8000-000000000002",
  mystery: "00000000-0000-4000-8000-000000000003",
  stageCurrent: "00000000-0000-4000-8000-000000000004",
} as const;

/** Native IndexedDB helpers, independent of the code under test. */
export async function installLibraryHelpers(page: Page): Promise<void> {
  await page.addInitScript((ids) => {
    const VERSION_6_STORES = [
      "books",
      "control",
      "heads",
      "recovery",
      "stages",
      "assets",
      "reading",
      "print",
    ];
    const request = <T>(r: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
    window.libraryTest = {
      paths: {
        library: "/src/platform/browser/book-library.ts",
        writing: "/src/platform/browser/writing-repository.ts",
        backup: "/src/platform/browser/backup-repository.ts",
        points: "/src/platform/browser/restore-point-store.ts",
        book: "/src/features/book/index.ts",
      },
      async seedVersion6(name, rows) {
        const open = indexedDB.open(name, 60); // Dexie version 6 is native 60.
        open.onupgradeneeded = () => {
          for (const store of VERSION_6_STORES)
            open.result.createObjectStore(store, { keyPath: "id" });
        };
        const db = await request(open);
        const stores = Object.keys(rows);
        if (stores.length) {
          const tx = db.transaction(stores, "readwrite");
          for (const store of stores)
            for (const row of rows[store] ?? []) tx.objectStore(store).put(row);
          await new Promise<void>((resolve, reject) => {
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
          });
        }
        db.close();
      },
      async seedLegacyLayout(name, { unknownRecord = true } = {}) {
        const { createWritingBook }: typeof import("../../src/features/book") =
          await import(this.paths.book);
        const ports = {
          id: () => crypto.randomUUID(),
          now: () => "2026-12-01T12:00:00.000Z",
        };
        const current = { revision: 4, book: createWritingBook("UTC", ports) };
        const replaced = { revision: 2, book: createWritingBook("UTC", ports) };
        current.book.title = "Current book";
        replaced.book.title = "Earlier replaced book";
        const control = { owner: null, generation: 3 };
        const createdAt = "2026-12-02T12:00:00.000Z";
        await this.seedVersion6(name, {
          books: [
            { id: "active", payload: current },
            { id: "earlier", payload: replaced },
          ],
          heads: [{ id: "active", datasetId: "active" }],
          control: [{ id: "active", payload: control }],
          recovery: [
            {
              id: ids.pointCurrent,
              payload: {
                id: ids.pointCurrent,
                createdAt,
                saved: current,
                reason: "automatic",
              },
            },
            {
              id: ids.safetyReplaced,
              payload: {
                id: ids.safetyReplaced,
                createdAt,
                saved: replaced,
                reason: "pre-replacement",
              },
            },
            ...(unknownRecord
              ? [
                  {
                    id: ids.mystery,
                    payload: { unknown: "from a future build" },
                  },
                ]
              : []),
          ],
          stages: [
            {
              id: ids.stageCurrent,
              payload: {
                snapshot: { active: current, recovery: [] },
                baseline: current,
                control,
                createdAt,
              },
            },
          ],
          reading: [{ id: current.book.id, payload: { kept: "as is" } }],
        });
        return { current, replaced };
      },
      async dump(name) {
        const db = await request(indexedDB.open(name));
        const names = [...db.objectStoreNames];
        const stores: Rows = {};
        if (names.length) {
          const tx = db.transaction(names, "readonly");
          for (const store of names)
            stores[store] = await request(tx.objectStore(store).getAll());
        }
        const version = db.version;
        db.close();
        return { version, stores };
      },
    };
  }, LEGACY_IDS);
}
