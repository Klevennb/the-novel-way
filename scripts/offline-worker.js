/* Build substitutes the immutable manifest and content-derived version. */
const version = "__VERSION__";
const assets = ["__ASSETS__"];
const cacheName = `novel-way-assets-${version}`;

async function prepare(progress = () => {}) {
  const cache = await caches.open(cacheName);
  let completed = 0;
  for (const asset of assets) {
    let response = await cache.match(asset.url);
    if (!response) {
      response = await fetch(new Request(asset.url, { cache: "reload" }));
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
  event.waitUntil(prepare());
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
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
      } catch {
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
      const cached = await (await caches.open(cacheName)).match(asset);
      // Missing cache entries may be repaired online, but never disguised as a
      // successful offline preparation. Startup verifies the whole manifest.
      return cached ?? fetch(event.request);
    })(),
  );
});
