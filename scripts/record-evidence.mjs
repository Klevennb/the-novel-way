import {
  readFile,
  readdir,
  mkdir,
  writeFile,
  copyFile,
} from "node:fs/promises";
import path from "node:path";

const report = JSON.parse(await readFile("test-results/results.json", "utf8"));
const cases = [];
const measurements = [];
function visit(suites) {
  for (const suite of suites) {
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests) {
        const result = test.results.at(-1);
        cases.push({
          title: spec.title,
          browser: test.projectName,
          status: result?.status,
          durationMs: result?.duration,
        });
        for (const attachment of result?.attachments ?? []) {
          if (attachment.name.startsWith("measurements-") && attachment.body)
            measurements.push(
              JSON.parse(
                Buffer.from(attachment.body, "base64").toString("utf8"),
              ),
            );
        }
      }
    }
    visit(suite.suites ?? []);
  }
}
visit(report.suites);
if (cases.some((test) => test.status !== "passed"))
  throw new Error(
    "Evidence cannot report an unsuccessful browser suite as passed.",
  );
const offline = process.argv.includes("--offline");
if (!offline && measurements.length !== 4)
  throw new Error("Expected both large fixtures in both browsers.");
const manifest = JSON.parse(await readFile("package.json", "utf8"));
const installedBrowsers = JSON.parse(
  await readFile("node_modules/playwright-core/browsers.json", "utf8"),
).browsers.filter((browser) => ["chromium", "firefox"].includes(browser.name));
await mkdir("docs/evidence", { recursive: true });
await writeFile(
  `docs/evidence/phase-0-${offline ? "offline" : "browser"}.json`,
  JSON.stringify(
    {
      recordedAt: new Date().toISOString(),
      baseline: "720b6fc",
      node: process.version,
      platform: process.platform,
      dependencies: manifest.dependencies,
      playwright: manifest.devDependencies["@playwright/test"],
      installedBrowsers,
      measurements,
      cases,
    },
    null,
    2,
  ) + "\n",
);
for (const file of await readdir("test-results", { recursive: true })) {
  if (
    file.includes("-chromium") &&
    /(?:title|contents|chapter|picture)-page\.png$/.test(file)
  )
    await copyFile(
      path.join("test-results", file),
      path.join("docs/evidence", path.basename(file)),
    );
}
console.log(
  `Recorded ${cases.length} passing browser cases and ${measurements.length} measurements.`,
);
