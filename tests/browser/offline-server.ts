import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";

/** Real HTTP failures/updates also reach service-worker requests in Firefox. */
export async function offlineServer() {
  const state = {
    missing: false,
    update: false,
    stalled: false,
    stallJavascript: false,
    unavailable: false,
    resume: () => {},
  };
  const server = createServer(async (request, response) => {
    const pathname = new URL(request.url ?? "/", "http://localhost").pathname;
    const file = pathname === "/" ? "/index.html" : pathname;
    if (
      state.stalled &&
      (file === "/fonts/OFL.txt" ||
        (state.stallJavascript && /\/writing-[^/]+\.js$/.test(file)))
    )
      await new Promise<void>((resolve) => {
        state.resume = resolve;
      });
    if (state.unavailable || (state.missing && file === "/fonts/OFL.txt")) {
      response.writeHead(503).end("Unavailable");
      return;
    }
    try {
      let bytes = await readFile(path.join("dist", file));
      if (file === "/offline-worker.js" && state.update)
        bytes = Buffer.from(
          bytes
            .toString()
            .replace(
              /const version = "([^"]+)"/,
              'const version = "$1-update"',
            ),
        );
      const type =
        {
          ".html": "text/html",
          ".js": "text/javascript",
          ".css": "text/css",
          ".woff": "font/woff",
        }[path.extname(file)] ?? "application/octet-stream";
      response
        .writeHead(200, { "Content-Type": type, "Cache-Control": "no-store" })
        .end(bytes);
    } catch {
      response.writeHead(404).end("Missing");
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("Missing HTTP address");
  return {
    state,
    url: `http://127.0.0.1:${address.port}/writing.html`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
        server.closeAllConnections();
      }),
  };
}
