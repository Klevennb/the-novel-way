import { describe, expect, test } from "vitest";
import { browserTestRun } from "../../scripts/browser-test-options.mjs";

describe("browser test profiles", () => {
  test("defaults to uninstrumented behavior and forwards focused CLI arguments", () => {
    const args = [
      "tests/browser/writing.spec.ts",
      "--project=firefox",
      "--trace=on",
    ];
    const env = { PATH: "test-path", EXPERIMENT_PRODUCTION: "1" };
    const run = browserTestRun(args, env);
    expect(run.args).toEqual([
      "node_modules/@playwright/test/cli.js",
      "test",
      ...args,
    ]);
    expect(run.env).toEqual({
      ...env,
      BROWSER_TEST_PROFILE: "behavior",
      BROWSER_COVERAGE: "0",
      EXPERIMENT_PRODUCTION: "0",
    });
    expect(args).toHaveLength(3);
    expect(env).toEqual({ PATH: "test-path", EXPERIMENT_PRODUCTION: "1" });
  });

  test.each(["coverage", "stress", "release", "offline", "smoke"])(
    "selects the %s profile",
    (profile) => {
      const run = browserTestRun([`--profile=${profile}`, "--list"], {});
      expect(run.env.BROWSER_TEST_PROFILE).toBe(profile);
      expect(run.env.BROWSER_COVERAGE).toBe(profile === "coverage" ? "1" : "0");
      expect(run.env.EXPERIMENT_PRODUCTION).toBe(
        profile === "offline" ? "1" : "0",
      );
      expect(run.args).toEqual([
        "node_modules/@playwright/test/cli.js",
        "test",
        "--list",
      ]);
    },
  );

  test("accepts a separate profile value and honors explicit coverage disabling", () => {
    const run = browserTestRun(["--profile", "coverage"], {
      BROWSER_COVERAGE: "0",
    });
    expect(run.env.BROWSER_TEST_PROFILE).toBe("coverage");
    expect(run.env.BROWSER_COVERAGE).toBe("0");
  });

  test.each(["stress", "offline", "smoke"])(
    "prevents inherited instrumentation in %s",
    (profile) => {
      const run = browserTestRun([`--profile=${profile}`], {
        BROWSER_COVERAGE: "1",
      });
      expect(run.env.BROWSER_COVERAGE).toBe("0");
    },
  );

  test("retains the offline shortcut and forwards its filters", () => {
    const run = browserTestRun(
      ["--offline", "tests/browser/offline-print.spec.ts"],
      {},
    );
    expect(run.env.BROWSER_TEST_PROFILE).toBe("offline");
    expect(run.args.at(-1)).toBe("tests/browser/offline-print.spec.ts");
  });

  test.each([
    ["--profile"],
    ["--profile="],
    ["--profile=missing"],
    ["--profiles=stress"],
    ["--offline", "--profile=stress"],
    ["--profile=coverage", "--profile=release"],
  ])("rejects invalid or conflicting profile arguments: %j", (...args) => {
    expect(() => browserTestRun(args, {})).toThrow();
  });

  test("rejects an invalid coverage setting", () => {
    expect(() => browserTestRun([], { BROWSER_COVERAGE: "true" })).toThrow(
      "BROWSER_COVERAGE must be 0 or 1",
    );
  });
});
