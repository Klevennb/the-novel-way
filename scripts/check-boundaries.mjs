import ts from "typescript";
import path from "node:path";

const configFile = ts.readConfigFile("tsconfig.json", ts.sys.readFile);
const config = ts.parseJsonConfigFileContent(
  configFile.config,
  ts.sys,
  process.cwd(),
);
const program = ts.createProgram(config.fileNames, config.options);
const graph = new Map();
let failures = 0;
const normalize = (file) => path.resolve(file).replaceAll("\\", "/");
for (const source of program.getSourceFiles()) {
  const filename = normalize(source.fileName);
  if (!filename.includes("/src/") || filename.includes("/node_modules/"))
    continue;
  const edges = [];
  for (const node of source.statements) {
    if (!ts.isImportDeclaration(node) && !ts.isExportDeclaration(node))
      continue;
    if (
      node.isTypeOnly ||
      node.importClause?.isTypeOnly ||
      !node.moduleSpecifier ||
      !ts.isStringLiteral(node.moduleSpecifier)
    )
      continue;
    const bindings = node.importClause?.namedBindings;
    if (
      bindings &&
      ts.isNamedImports(bindings) &&
      bindings.elements.every((entry) => entry.isTypeOnly)
    )
      continue;
    const resolved = ts.resolveModuleName(
      node.moduleSpecifier.text,
      source.fileName,
      config.options,
      ts.sys,
    ).resolvedModule;
    if (!resolved) continue;
    const target = normalize(resolved.resolvedFileName);
    if (!target.includes("/src/") || target.includes("/node_modules/"))
      continue;
    edges.push(target);
    const fromFeature = filename.match(/\/features\/([^/]+)\//)?.[1];
    const toFeature = target.match(/\/features\/([^/]+)\/(.*)/);
    if (
      toFeature &&
      fromFeature !== toFeature[1] &&
      !["index.ts", "content.ts"].includes(toFeature[2])
    ) {
      console.error(`Private feature import: ${filename} -> ${target}`);
      failures++;
    }
    if (filename.includes("/shared/") && toFeature) {
      console.error(`Shared code depends on a feature: ${filename}`);
      failures++;
    }
  }
  graph.set(filename, edges);
}
const complete = new Set();
function visit(file, stack = []) {
  if (stack.includes(file)) {
    console.error(`Dependency cycle: ${[...stack, file].join(" -> ")}`);
    failures++;
    return;
  }
  if (complete.has(file)) return;
  for (const target of graph.get(file) ?? []) visit(target, [...stack, file]);
  complete.add(file);
}
for (const file of graph.keys()) visit(file);
if (failures) process.exitCode = 1;
else console.log("Feature boundaries and runtime dependency cycles passed.");
