const profiles = [
  "behavior",
  "coverage",
  "stress",
  "release",
  "offline",
  "smoke",
];

/** Resolve wrapper options without changing the caller's arguments or environment. */
export function browserTestRun(arguments_, environment) {
  const args = [];
  let profile;
  for (let index = 0; index < arguments_.length; index++) {
    const argument = arguments_[index];
    if (argument === "--offline" || argument.startsWith("--profile")) {
      if (profile) throw new Error("Choose only one browser test profile.");
      if (argument === "--offline") profile = "offline";
      else if (argument === "--profile") profile = arguments_[++index];
      else if (argument.startsWith("--profile=")) profile = argument.slice(10);
      else throw new Error(`Unknown browser test option: ${argument}`);
      if (!profiles.includes(profile))
        throw new Error(
          `Choose a browser test profile: ${profiles.join(", ")}.`,
        );
    } else args.push(argument);
  }
  profile ??= "behavior";
  const coverage =
    profile === "offline" || profile === "stress" || profile === "smoke"
      ? "0"
      : (environment.BROWSER_COVERAGE ?? (profile === "coverage" ? "1" : "0"));
  if (coverage !== "0" && coverage !== "1")
    throw new Error("BROWSER_COVERAGE must be 0 or 1.");
  return {
    args: ["node_modules/@playwright/test/cli.js", "test", ...args],
    env: {
      ...environment,
      BROWSER_TEST_PROFILE: profile,
      BROWSER_COVERAGE: coverage,
      EXPERIMENT_PRODUCTION: profile === "offline" ? "1" : "0",
    },
  };
}
