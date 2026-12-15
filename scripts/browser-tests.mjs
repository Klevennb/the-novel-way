import { spawnSync } from "node:child_process";
import { browserTestRun } from "./browser-test-options.mjs";

const run = browserTestRun(process.argv.slice(2), process.env);
const result = spawnSync(process.execPath, run.args, {
  stdio: "inherit",
  env: run.env,
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
