import { spawnSync } from "node:child_process";

const args = process.argv.slice(2);
const offline = args[0] === "--offline";
if (offline) args.shift();
if (offline && args.length === 0) args.push("tests/browser/offline.spec.ts");
const result = spawnSync(
  process.execPath,
  ["node_modules/@playwright/test/cli.js", "test", ...args],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      BROWSER_COVERAGE: offline ? "0" : "1",
      EXPERIMENT_PRODUCTION: offline ? "1" : "0",
    },
  },
);
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
