export const smokeCases = [
  {
    file: "writing.spec.ts",
    title:
      "saved prose survives shutting down and restarting the browser with its profile",
  },
  {
    file: "writing.spec.ts",
    title:
      "creates a book, saves Unicode prose, and reopens in a new browser context",
  },
  {
    file: "writing.spec.ts",
    title:
      "failed saves retain the latest prose for recovery download and retry",
  },
  {
    file: "print.spec.ts",
    title:
      "one local PDF supplies chapter destinations, page totals, text, and viewer bytes",
  },
];

const browsers = ["chromium", "firefox"];
const key = (file, title, browser) => JSON.stringify([file, title, browser]);
const required = smokeCases
  .flatMap(({ file, title }) =>
    browsers.map((browser) => key(file, title, browser)),
  )
  .sort();

/** Validate discovery before launch, or require every executed case to pass. */
export function verifySmokeReport(report, requirePassed = false) {
  if (!Array.isArray(report?.suites) || report.errors?.length)
    throw new Error("Smoke gate discovery or reporting failed.");
  const selected = [];
  function visit(suites) {
    for (const suite of suites) {
      for (const spec of suite.specs ?? []) {
        for (const test of spec.tests ?? []) {
          if (typeof spec.file !== "string" || typeof spec.title !== "string")
            throw new Error("Smoke report is missing test identities.");
          selected.push(
            key(spec.file.replaceAll("\\", "/"), spec.title, test.projectName),
          );
          if (test.expectedStatus !== "passed")
            throw new Error(
              "Smoke gate cannot include skipped or expected-failure cases.",
            );
          if (
            requirePassed &&
            (test.results?.length !== 1 || test.results[0].status !== "passed")
          )
            throw new Error(
              "Every smoke case must pass once, without skips or retries.",
            );
        }
      }
      visit(suite.suites ?? []);
    }
  }
  visit(report.suites);
  selected.sort();
  if (
    selected.length !== required.length ||
    selected.some((value, index) => value !== required[index])
  )
    throw new Error(
      "Smoke gate must run all four required journeys in Chromium and Firefox. Use test:browser for focused or filtered checks.",
    );
  return selected.length;
}
