import { readFile, readdir, mkdir } from "node:fs/promises";
import path from "node:path";
import v8ToIstanbul from "v8-to-istanbul";
import coverageLibrary from "istanbul-lib-coverage";
import reportLibrary from "istanbul-lib-report";
import reports from "istanbul-reports";

const unitCoverage = coverageLibrary.createCoverageMap(
  JSON.parse(await readFile("coverage/coverage-final.json", "utf8")),
);
const coverage = coverageLibrary.createCoverageMap({});
const browserCoverageDirectory = "test-results/coverage";
const files = await readdir(browserCoverageDirectory, { recursive: true });
const collected = files.filter((file) =>
  file.endsWith("browser-coverage.json"),
);
if (!collected.length)
  throw new Error(
    "No browser coverage found. Run npm run test:browser:coverage.",
  );
for (const file of collected) {
  const entries = JSON.parse(
    await readFile(path.join(browserCoverageDirectory, file), "utf8"),
  );
  for (const entry of entries) {
    if (!entry.source) continue;
    const url = new URL(entry.url);
    // Vite's worker imports are generated constructors, not worker coverage.
    if (url.searchParams.has("worker")) continue;
    const filename = path.resolve(decodeURIComponent(url.pathname).slice(1));
    if (
      /[/\\]features[/\\](book[/\\](writing-(book|session|validation|control)|editing-workspace|chapter-recovery|trash-retention)|notes[/\\]chapter-notes|media[/\\](image-format|asset)|manuscript[/\\]word-count|recovery[/\\](backup-(model|codec|archive|reminder)|book-replacement|restore-points|storage-cleanup|checkpoint-scheduler)|brainstorming[/\\](idea-board|board-(commands|trash|transition|errors)|trash-(preservation|expiry)|mind-map(-(commands|nodes|transition|errors|layout|moves))?))\.ts$/.test(
        filename,
      ) &&
      unitCoverage.files().includes(filename)
    )
      continue;
    const converter = v8ToIstanbul(filename, 0, { source: entry.source });
    await converter.load();
    converter.applyCoverage(entry.functions);
    coverage.merge(converter.toIstanbul());
  }
}
// Vitest and browser V8 use different statement/function boundaries. Prefer
// browser coverage for overlapping files instead of double-counting both maps.
for (const file of unitCoverage.files()) {
  if (!coverage.files().includes(file))
    coverage.addFileCoverage(unitCoverage.fileCoverageFor(file));
}
const critical = coverageLibrary.createCoverageMap({});
for (const file of coverage.files()) {
  if (
    /[/\\](features[/\\](manuscript|book|notes|recovery|media)[/\\]|features[/\\]brainstorming[/\\](idea-board|board-(commands|trash|transition|errors)|trash-(preservation|expiry)|mind-map(-(commands|nodes|transition|errors|layout|moves))?)\.ts$|platform[/\\]browser[/\\])/.test(
      file,
    )
  )
    critical.addFileCoverage(coverage.fileCoverageFor(file));
}
await mkdir("coverage/combined", { recursive: true });
const context = reportLibrary.createContext({
  dir: "coverage/combined",
  coverageMap: coverage,
});
for (const reporter of ["text", "json", "html", "json-summary"])
  reports.create(reporter).execute(context);
const summary = critical.getCoverageSummary();
const overall = coverage.getCoverageSummary();
console.log(
  "Critical editor/persistence coverage:",
  JSON.stringify(summary.toJSON()),
);
if (
  summary.lines.pct < 90 ||
  summary.branches.pct < 80 ||
  summary.functions.pct < 90 ||
  overall.lines.pct < 80
)
  process.exitCode = 1;
