import { describe, expect, test } from "vitest";
import {
  smokeCases,
  verifySmokeReport,
} from "../../scripts/smoke-test-selection.mjs";

function report(executed = false) {
  return {
    suites: [
      {
        specs: smokeCases.map(({ file, title }) => ({
          file,
          title,
          tests: ["chromium", "firefox"].map((projectName) => ({
            projectName,
            expectedStatus: "passed",
            results: executed ? [{ status: "passed" }] : [],
          })),
        })),
      },
    ],
  };
}

describe("smoke gate report verification", () => {
  test("requires all four journeys in both browsers before launch", () => {
    expect(verifySmokeReport(report())).toBe(8);
  });

  test("accepts eight actual passing executions", () => {
    expect(verifySmokeReport(report(true), true)).toBe(8);
  });

  test("rejects a partial browser selection", () => {
    const selected = report();
    for (const spec of selected.suites[0].specs) spec.tests.pop();
    expect(() => verifySmokeReport(selected)).toThrow(
      "all four required journeys",
    );
  });

  test("rejects duplicated cases rather than accepting their count", () => {
    const selected = report();
    selected.suites[0].specs[1] = selected.suites[0].specs[0];
    expect(() => verifySmokeReport(selected)).toThrow(
      "all four required journeys",
    );
  });

  test.each(["failed", "skipped", "timedOut", "interrupted"])(
    "rejects a %s result",
    (status) => {
      const selected = report(true);
      selected.suites[0].specs[0].tests[0].results[0].status = status;
      expect(() => verifySmokeReport(selected, true)).toThrow(
        "Every smoke case must pass once",
      );
    },
  );

  test("rejects skipped or expected-failure declarations", () => {
    const selected = report();
    selected.suites[0].specs[0].tests[0].expectedStatus = "failed";
    expect(() => verifySmokeReport(selected)).toThrow(
      "cannot include skipped or expected-failure",
    );
  });

  test("rejects a pass obtained by retrying a failed attempt", () => {
    const selected = report(true);
    selected.suites[0].specs[0].tests[0].results.unshift({ status: "failed" });
    expect(() => verifySmokeReport(selected, true)).toThrow(
      "without skips or retries",
    );
  });

  test("does not mistake discovery for executed passing tests", () => {
    expect(() => verifySmokeReport(report(), true)).toThrow(
      "Every smoke case must pass once",
    );
  });

  test("rejects an empty or malformed report", () => {
    expect(() => verifySmokeReport({ suites: [] })).toThrow(
      "all four required journeys",
    );
    expect(() => verifySmokeReport({})).toThrow(
      "discovery or reporting failed",
    );
  });

  test("rejects reported runner errors even if all cases passed", () => {
    expect(() =>
      verifySmokeReport(
        { ...report(true), errors: [{ message: "Runner failed" }] },
        true,
      ),
    ).toThrow("discovery or reporting failed");
  });
});
