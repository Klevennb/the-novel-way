import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { browserTestRun } from "./browser-test-options.mjs";
import { verifySmokeReport } from "./smoke-test-selection.mjs";

const run = browserTestRun(process.argv.slice(2), process.env);
const smoke =
  run.env.BROWSER_TEST_PROFILE === "smoke" &&
  !run.args.some((argument) => ["--list", "--help", "-h"].includes(argument));
const smokeReport = "test-results/smoke/results.json";
if (smoke) {
  // Failed discovery must not leave a previous successful gate report behind.
  rmSync(smokeReport, { force: true });
  const discovery = spawnSync(
    process.execPath,
    [...run.args, "--list", "--reporter=json"],
    {
      env: run.env,
      encoding: "utf8",
      timeout: 30_000,
      maxBuffer: 4 * 1024 * 1024,
    },
  );
  if (discovery.error) throw discovery.error;
  if (discovery.status !== 0)
    throw new Error(
      `Smoke discovery failed: ${discovery.stderr || discovery.stdout}`,
    );
  verifySmokeReport(JSON.parse(discovery.stdout));
}
const result = spawnSync(process.execPath, run.args, {
  stdio: "inherit",
  env: run.env,
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
if (smoke && result.status === 0) {
  if (!existsSync(smokeReport))
    throw new Error(
      "Smoke gate did not produce a fresh JSON report. Keep the configured reporters enabled.",
    );
  verifySmokeReport(JSON.parse(readFileSync(smokeReport, "utf8")), true);
  console.log(
    "Smoke gate passed: all 8 required checks passed without retries.",
  );
}
