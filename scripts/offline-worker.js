/* Build substitutes the immutable manifest and content-derived version. */
const version = "__VERSION__";
const assets = ["__ASSETS__"];
const storageVersions = "__STORAGE_VERSIONS__";
const cacheName = `novel-way-assets-${version}`;
const PREPARATION_TIMEOUT_MS = 120_000;
const STARTUP_REPAIR_TIMEOUT_MS = 15_000;

// Chapters use the oldest format that can hold their content. Plain prose,
// footnotes and citations can therefore coexist in one supported book.
function supportedVersion(value, latest) {
  return Number.isInteger(value) && value >= 1 && value <= latest;
}

// This preflight never requests a database version or writes book records.
// Full content validation belongs to the application before editing.
function compatibleStorage() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("the-novel-way-writing");
    let absent = false;
    request.onupgradeneeded = () => {
      absent = true;
      request.transaction.abort();
    };
    request.onerror = () => (absent ? resolve() : reject(request.error));
    request.onsuccess = () => {
      const db = request.result;
      const fail = () => {
        db.close();
        reject(
          new Error(
            "Stored data needs a compatible application. Existing caches and book data are preserved.",
          ),
        );
      };
      // Dexie uses ten native IndexedDB versions per declared version.
      if (db.version > storageVersions.database * 10) {
        fail();
        return;
      }
      const names = ["books", "recovery", "stages", "library"].filter((name) =>
        db.objectStoreNames.contains(name),
      );
      if (!names.length) {
        db.close();
        resolve();
        return;
      }
      const transaction = db.transaction(names, "readonly");
      let compatible = true;
      const check = (saved) => {
        const book = saved?.book;
        if (
          !book ||
          !supportedVersion(book.schemaVersion, storageVersions.book) ||
          book.countVersion !== storageVersions.wordCount
        ) {
          compatible = false;
          return;
        }
        const chapters = [
          book.chapter,
          ...(book.remainingChapters ?? []),
          ...(book.trash ?? []).map((item) => item.chapter),
        ];
        if (
          chapters.some(
            (chapter) =>
              chapter &&
              !supportedVersion(
                chapter.document?.version,
                storageVersions.document,
              ),
          )
        )
          compatible = false;
      };
      for (const name of names) {
        const cursor = transaction.objectStore(name).openCursor();
        cursor.onsuccess = () => {
          if (!cursor.result) return;
          try {
            const payload = cursor.result.value.payload;
            if (name === "library") {
              if (!supportedVersion(payload.version, storageVersions.library))
                compatible = false;
            } else if (name === "books") check(payload);
            else if (name === "recovery") check(payload.saved);
            else {
              check(payload.snapshot.active);
              payload.snapshot.recovery.forEach((record) =>
                check(record.saved),
              );
              if (payload.baseline) check(payload.baseline);
            }
          } catch {
            compatible = false;
          }
          cursor.result.continue();
        };
      }
      transaction.oncomplete = () => {
        if (compatible) {
          db.close();
          resolve();
        } else fail();
      };
      transaction.onabort = () => {
        db.close();
        reject(transaction.error);
      };
    };
  });
}

async function prepare(
  progress = () => {},
  signal = AbortSignal.timeout(PREPARATION_TIMEOUT_MS),
) {
  const cache = await caches.open(cacheName);
  let completed = 0;
  for (const asset of assets) {
    signal.throwIfAborted();
    let response = await cache.match(asset.url);
    if (!response) {
      response = await fetch(
        new Request(asset.url, { cache: "reload", signal }),
      );
      if (!response.ok || response.redirected || response.type === "opaque")
        throw new Error(`Could not cache ${asset.url}`);
    }
    const digest = await crypto.subtle.digest(
      "SHA-256",
      await response.clone().arrayBuffer(),
    );
    const actual = Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
    if (actual !== asset.hash) {
      await cache.delete(asset.url);
      throw new Error(`Offline asset differs from this build: ${asset.url}`);
    }
    await cache.put(asset.url, response);
    progress(++completed, assets.length);
  }
}

self.addEventListener("install", (event) => {
  // Never skipWaiting: an update cannot take control of an existing writer.
  event.waitUntil(prepare().then(compatibleStorage));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      await compatibleStorage();
      await prepare();
      for (const name of await caches.keys()) {
        if (name.startsWith("novel-way-assets-") && name !== cacheName)
          await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  );
});
self.addEventListener("message", (event) => {
  if (event.data?.type !== "PREPARE" || !event.ports[0]) return;
  const port = event.ports[0];
  event.waitUntil(
    (async () => {
      try {
        await prepare((completed, total) =>
          port.postMessage({ kind: "progress", completed, total }),
        );
        port.postMessage({ kind: "ready", version });
      } catch (error) {
        console.error("Offline asset preparation failed", error);
        port.postMessage({ kind: "failed" });
      }
    })(),
  );
});
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin)
    return;
  const asset = url.pathname === "/" ? "/index.html" : url.pathname;
  if (!assets.some((entry) => entry.url === asset)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName);
      if (event.request.mode === "navigate") {
        const required = assets.filter((entry) =>
          /\.(html|js|css)$/.test(entry.url),
        );
        const present = await Promise.all(
          required.map((entry) => cache.match(entry.url)),
        );
        if (present.some((response) => !response)) {
          try {
            await prepare(
              undefined,
              AbortSignal.timeout(STARTUP_REPAIR_TIMEOUT_MS),
            );
          } catch (error) {
            console.error("Offline startup assets unavailable", error);
            return new Response(
              `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>The Novel Way — Offline recovery</title><main><h1>Reconnect to reopen your book</h1><p>Required application files are missing. Your book storage has not been changed. Connect to the internet, then reopen this page to repair offline use. If an update is waiting, save any writing in other tabs, close all app tabs, and reopen.</p><a href="/">Retry opening the writing app</a></main></html>`,
              {
                status: 503,
                headers: { "Content-Type": "text/html; charset=utf-8" },
              },
            );
          }
        }
      }
      const cached = await cache.match(asset);
      // Missing cache entries may be repaired online, but never disguised as a
      // successful offline preparation. Startup verifies the whole manifest.
      return cached ?? fetch(event.request);
    })(),
  );
});
