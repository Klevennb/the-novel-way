// Run the sharing service locally for the browser journeys: apply its
// migrations to the given local state, then serve it until stopped.
//
//   node service/dev.mjs --port 8788 --persist-to .wrangler/sharing-e2e
//
// --test-clock serves tests/clock-worker.ts instead, whose clock the
// browser journeys can move. Never use it for anything but tests.
import { spawn, spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const here = path.dirname(fileURLToPath(import.meta.url));
const wrangler = path.join(
  here,
  "..",
  "node_modules",
  "wrangler",
  "bin",
  "wrangler.js",
);
const config = path.join(here, "wrangler.jsonc");
const { values } = parseArgs({
  options: {
    port: { type: "string", default: "8788" },
    "persist-to": { type: "string", default: ".wrangler/sharing-dev" },
    origins: { type: "string", default: "http://127.0.0.1:4174" },
    "test-clock": { type: "boolean", default: false },
  },
});
const persist = ["--local", "--persist-to", values["persist-to"]];
const migrated = spawnSync(
  process.execPath,
  [wrangler, "d1", "migrations", "apply", "DB", "--config", config, ...persist],
  { stdio: "inherit" },
);
if (migrated.status !== 0) process.exit(migrated.status ?? 1);
const server = spawn(
  process.execPath,
  [
    wrangler,
    "dev",
    ...(values["test-clock"]
      ? [path.join(here, "tests", "clock-worker.ts")]
      : []),
    "--config",
    config,
    "--ip",
    "127.0.0.1",
    "--port",
    values.port,
    "--var",
    `APP_ORIGINS:${values.origins}`,
    ...persist,
  ],
  { stdio: "inherit" },
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => server.kill(signal));
server.on("exit", (code) => process.exit(code ?? 0));
