import { describe, expect, test } from "vitest";
import { verifyBrowserProfiles } from "../../scripts/check-browser-profiles.mjs";
import { smokeCases } from "../../scripts/smoke-test-selection.mjs";

function report(entries) {
  return {
    suites: entries.map(([file, title, browser, tags = []]) => ({
      title: file,
      specs: [
        {
          file,
          title,
          tags,
          tests: [{ projectName: browser, expectedStatus: "passed" }],
        },
      ],
    })),
  };
}

function fixture() {
  const smoke = smokeCases.flatMap(({ file, title }) =>
    ["chromium", "firefox"].map((browser) => [
      file,
      title,
      browser,
      ["@smoke"],
    ]),
  );
  const behavior = [
    ["writing.spec.ts", "saves writing", "chromium"],
    ["writing.spec.ts", "saves writing", "firefox"],
  ];
  const release = [
    ["release-journey.spec.ts", "whole book", "chromium", ["@release"]],
    ["release-journey.spec.ts", "whole book", "firefox", ["@release"]],
  ];
  const stress = [
    [
      "chromium/viewer-memory.spec.ts",
      "steady memory",
      "chromium",
      ["@stress"],
    ],
  ];
  return {
    release: report([...behavior, ...smoke, ...release, ...stress]),
    behavior: report([...behavior, ...smoke]),
    coverage: report([
      behavior[0],
      release[0],
      ...smoke.filter((test) => test[2] === "chromium"),
    ]),
    stress: report(stress),
    smoke: report(smoke),
    offline: report([["offline.spec.ts", "opens offline", "chromium"]]),
  };
}

const files = [
  "writing.spec.ts",
  "print.spec.ts",
  "release-journey.spec.ts",
  "chromium/viewer-memory.spec.ts",
  "offline.spec.ts",
];

describe("browser profile discovery guard", () => {
  test("accepts the JSON reporter's tags without leading @", () => {
    const reports = fixture();
    for (const report of Object.values(reports))
      for (const suite of report.suites)
        for (const spec of suite.specs)
          spec.tags = spec.tags.map((tag) => tag.replace(/^@/, ""));
    expect(verifyBrowserProfiles(reports, files).release).toBe(13);
  });

  test("accounts for both browser projects and separate release, stress, and offline gates", () => {
    expect(verifyBrowserProfiles(fixture(), files)).toEqual({
      release: 13,
      behavior: 10,
      coverage: 6,
      stress: 1,
      offline: 1,
      smoke: 8,
    });
  });

  test("rejects a case missing from everyday behavior", () => {
    const reports = fixture();
    reports.behavior.suites.pop();
    expect(() => verifyBrowserProfiles(reports, files)).toThrow(
      "behavior discovery",
    );
  });

  test("rejects removing a required smoke journey from every profile", () => {
    const reports = fixture();
    for (const report of Object.values(reports))
      report.suites = report.suites.filter(
        (suite) => suite.specs[0].title !== smokeCases[0].title,
      );
    expect(() => verifyBrowserProfiles(reports, files)).toThrow(
      "all four required journeys",
    );
  });

  test("rejects a smoke journey becoming release-only", () => {
    const reports = fixture();
    reports.release.suites
      .find((suite) => suite.specs[0].tags.includes("@smoke"))
      .specs[0].tags.push("@release");
    expect(() => verifyBrowserProfiles(reports, files)).toThrow(
      "Smoke cases must remain everyday behavior",
    );
  });

  test("rejects a stress case leaking into coverage", () => {
    const reports = fixture();
    reports.coverage.suites.push(...reports.stress.suites);
    expect(() => verifyBrowserProfiles(reports, files)).toThrow(
      "coverage discovery",
    );
  });

  test("rejects a new spec missing from every required gate", () => {
    expect(() =>
      verifyBrowserProfiles(fixture(), [...files, "new.spec.ts"]),
    ).toThrow("Every browser spec");
  });

  test("rejects overlapping release and stress classification", () => {
    const reports = fixture();
    reports.release.suites.at(-1).specs[0].tags.push("@release");
    expect(() => verifyBrowserProfiles(reports, files)).toThrow(
      "both stress and release-only",
    );
  });

  test("rejects unsuccessful Playwright discovery", () => {
    const reports = fixture();
    reports.coverage.errors = [{ message: "Could not load a spec" }];
    expect(() => verifyBrowserProfiles(reports, files)).toThrow(
      "Browser discovery must succeed",
    );
  });
});
