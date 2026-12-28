import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { unstable_startWorker } from "wrangler";

/**
 * The deployed app's hosting config, served locally by Miniflare. Routes and
 * offline preparation both depend on pages answering at their exact `.html`
 * paths, so a redirect to `/setup` breaks starting a novel and going offline.
 */
const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const STARTUP_TIMEOUT_MS = 60_000;

let site: string;
let base: string;
let dispose: () => Promise<void>;

beforeAll(async () => {
  site = mkdtempSync(path.join(tmpdir(), "novelway-hosting-"));
  copyFileSync(
    path.join(ROOT, "wrangler.jsonc"),
    path.join(site, "wrangler.jsonc"),
  );
  mkdirSync(path.join(site, "hosting"));
  copyFileSync(
    path.join(ROOT, "hosting", "worker.ts"),
    path.join(site, "hosting", "worker.ts"),
  );
  const dist = path.join(site, "dist");
  mkdirSync(dist);
  writeFileSync(path.join(dist, "index.html"), "<title>Bookshelf</title>");
  writeFileSync(path.join(dist, "setup.html"), "<title>Setup</title>");
  writeFileSync(path.join(dist, "offline-worker.js"), "// worker");
  const worker = await unstable_startWorker({
    config: path.join(site, "wrangler.jsonc"),
    dev: { server: { port: 0 }, inspector: false, logLevel: "warn" },
  });
  await worker.ready;
  base = (await worker.url).href;
  dispose = () => worker.dispose();
}, STARTUP_TIMEOUT_MS);

afterAll(async () => {
  await dispose?.();
  rmSync(site, { recursive: true, force: true });
});

const get = (pathname: string) =>
  fetch(new URL(pathname, base), { redirect: "manual" });

describe("app hosting", () => {
  it("serves a page at its exact .html path, keeping the query", async () => {
    const response = await get("/setup.html?entry=e1");
    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    expect(await response.text()).toContain("Setup");
  });

  it("serves the bookshelf at / and at /index.html", async () => {
    for (const pathname of ["/", "/index.html"]) {
      const response = await get(pathname);
      expect(response.status, pathname).toBe(200);
      expect(await response.text()).toContain("Bookshelf");
    }
  });

  it("answers a missing page with 404, not the bookshelf", async () => {
    const response = await get("/writing.html");
    expect(response.status).toBe(404);
  });

  it("serves the offline worker without a redirect", async () => {
    const response = await get("/offline-worker.js");
    expect(response.status).toBe(200);
  });
});
