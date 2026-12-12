import { WRITING_DATABASE_NAME } from "./writing-database";
import { diagnosticValue } from "./diagnostic-values";

export interface StorageDiagnostic {
  format: "the-novel-way-storage-diagnostic";
  version: 1;
  databaseVersion: number;
  stores: {
    name: string;
    keyPath: string | string[] | null;
    autoIncrement: boolean;
    keys: IDBValidKey[];
    values: unknown[];
  }[];
}

function result<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** No requested version, schema upgrade, write transaction or data validation. */
export async function readStorageDiagnostic(
  name = WRITING_DATABASE_NAME,
): Promise<StorageDiagnostic> {
  const request = indexedDB.open(name);
  // Diagnostic recovery must not create a database when none exists.
  request.onupgradeneeded = () => request.transaction?.abort();
  const db = await result(request);
  try {
    const names = [...db.objectStoreNames];
    if (!names.length)
      return {
        format: "the-novel-way-storage-diagnostic",
        version: 1,
        databaseVersion: db.version,
        stores: [],
      };
    const transaction = db.transaction(names, "readonly");
    const completed = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onabort = () =>
        reject(transaction.error ?? new Error("Diagnostic read interrupted"));
    });
    const reads = names.map(async (name) => {
      const store = transaction.objectStore(name);
      const [keys, values] = await Promise.all([
        result(store.getAllKeys()),
        result<unknown[]>(store.getAll()),
      ]);
      return {
        name,
        keyPath: store.keyPath,
        autoIncrement: store.autoIncrement,
        keys,
        values,
      };
    });
    // Observe transaction failures even when a particular read fails first.
    const [stores] = await Promise.all([Promise.all(reads), completed]);
    return {
      format: "the-novel-way-storage-diagnostic",
      version: 1,
      databaseVersion: db.version,
      stores,
    };
  } finally {
    db.close();
  }
}

/** Binary picture data is included; this is a diagnostic, not a full backup. */
export async function serializeStorageDiagnostic(
  diagnostic: StorageDiagnostic,
): Promise<string> {
  return JSON.stringify(await diagnosticValue(diagnostic));
}

export async function downloadStorageDiagnostic(): Promise<void> {
  const text = await serializeStorageDiagnostic(await readStorageDiagnostic());
  const url = URL.createObjectURL(
    new Blob([text], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "the-novel-way-storage-diagnostic.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
