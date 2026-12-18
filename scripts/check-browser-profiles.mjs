import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { browserTestRun } from "./browser-test-options.mjs";
import { verifySmokeReport } from "./smoke-test-selection.mjs";

function cases(report) {
  assert.equal(
    report.errors?.length ?? 0,
    0,
    "Browser discovery must succeed.",
  );
  const found = [];
  function visit(suites, parents = []) {
    for (const suite of suites) {
      const titles = [...parents, suite.title];
      for (const spec of suite.specs ?? []) {
        for (const test of spec.tests) {
          found.push({
            key: JSON.stringify([
              spec.file,
              ...titles,
              spec.title,
              test.projectName,
            ]),
            file: spec.file.replaceAll("\\", "/"),
            // Playwright's JSON reporter omits the leading @ from tags.
            tags: (spec.tags ?? []).map((tag) =>
              tag.startsWith("@") ? tag : `@${tag}`,
            ),
            browser: test.projectName,
          });
        }
      }
      visit(suite.suites ?? [], titles);
    }
  }
  visit(report.suites);
  return found;
}

/** Compare real Playwright discovery, including generated cases and browser projects. */
export function verifyBrowserProfiles(reports, sourceFiles) {
  const listed = Object.fromEntries(
    Object.entries(reports).map(([profile, report]) => [
      profile,
      cases(report),
    ]),
  );
  const release = listed.release;
  assert.ok(release.length > 0, "The full release gate must contain tests.");
  assert.ok(listed.offline.length > 0, "The offline gate must contain tests.");
  assert.ok(listed.stress.length > 0, "The stress gate must contain tests.");
  const isStress = (test) => test.tags.includes("@stress");
  const isRelease = (test) => test.tags.includes("@release");
  const isSmoke = (test) => test.tags.includes("@smoke");
  verifySmokeReport(reports.smoke);
  assert.ok(
    release
      .filter(isSmoke)
      .every((test) => !isStress(test) && !isRelease(test)),
    "Smoke cases must remain everyday behavior, not release-only or stress cases.",
  );
  assert.ok(
    release.every((test) => !(isStress(test) && isRelease(test))),
    "A case must not belong to both stress and release-only groups.",
  );
  const expected = {
    behavior: release.filter((test) => !isStress(test) && !isRelease(test)),
    coverage: release.filter(
      (test) => !isStress(test) && test.browser === "chromium",
    ),
    stress: release.filter(isStress),
    smoke: release.filter(isSmoke),
  };
  for (const [profile, selected] of Object.entries(expected)) {
    const actual = listed[profile].map((test) => test.key).sort();
    const required = selected.map((test) => test.key).sort();
    const missing = required.filter((key) => !actual.includes(key));
    const unexpected = actual.filter((key) => !required.includes(key));
    assert.ok(
      actual.length === required.length &&
        actual.every((key, index) => key === required[index]),
      `${profile} discovery must match its required cases. Missing: ${missing.slice(0, 3).join(", ") || "none"}. Unexpected: ${unexpected.slice(0, 3).join(", ") || "none"}.`,
    );
  }
  assert.ok(release.every((test) => !test.file.startsWith("offline")));
  assert.ok(listed.offline.every((test) => test.file.startsWith("offline")));
  const discoveredFiles = new Set(
    [...release, ...listed.offline].map((test) => test.file),
  );
  assert.deepEqual(
    [...discoveredFiles].sort(),
    sourceFiles.map((file) => file.replaceAll("\\", "/")).sort(),
    "Every browser spec must appear in a required release or offline gate.",
  );
  return Object.fromEntries(
    Object.entries(listed).map(([profile, tests]) => [profile, tests.length]),
  );
}

function discover(profile) {
  const run = browserTestRun(
    [`--profile=${profile}`, "--list", "--reporter=json"],
    process.env,
  );
  const result = spawnSync(process.execPath, run.args, {
    env: run.env,
    encoding: "utf8",
    timeout: 30_000,
    maxBuffer: 32 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  if (result.status !== 0)
    throw new Error(
      `${profile} discovery failed: ${result.stderr || result.stdout}`,
    );
  return JSON.parse(result.stdout);
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const reports = {};
  for (const profile of [
    "release",
    "behavior",
    "coverage",
    "stress",
    "offline",
    "smoke",
  ])
    reports[profile] = discover(profile);
  const sourceFiles = (
    await readdir("tests/browser", { recursive: true })
  ).filter((file) => file.endsWith(".spec.ts"));
  console.log(
    "Browser profile discovery passed:",
    verifyBrowserProfiles(reports, sourceFiles),
  );
}
