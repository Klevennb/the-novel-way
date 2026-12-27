#!/usr/bin/env node
// Issue one-time activation codes for the sharing service.
//
//   npm run sharing:codes -- --local [--count 3] [--label "pilot author"]
//   npm run sharing:codes -- --remote --count 1
//
// Codes are generated here and printed once. Only their SHA-256 hashes reach
// the database, so nobody, including the operator, can read a code back.
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  displayCode,
  insertSql,
  newCode,
  parseArguments,
} from "./activation-codes.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const config = path.join(here, "..", "wrangler.jsonc");
const wrangler = path.join(
  path.dirname(createRequire(import.meta.url).resolve("wrangler/package.json")),
  "bin",
  "wrangler.js",
);

function main() {
  let options;
  try {
    options = parseArguments(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    return 2;
  }
  const codes = Array.from({ length: options.count }, () => newCode());
  const sql = insertSql(codes, options.label, new Date().toISOString());
  const args = [
    wrangler,
    "d1",
    "execute",
    "DB",
    "--config",
    config,
    `--${options.target}`,
    ...(options.persistTo ? ["--persist-to", options.persistTo] : []),
    "--command",
    sql,
  ];
  // Wrangler's own output shows only the hashes it inserted, never a code.
  const result = spawnSync(process.execPath, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (result.status !== 0) {
    console.error(
      "No codes were issued: the database did not accept them.",
      result.stderr || result.stdout,
    );
    return 1;
  }
  console.log(
    `Issued ${codes.length} activation code${codes.length === 1 ? "" : "s"}. Each works once and is not shown again:`,
  );
  for (const code of codes) console.log(displayCode(code));
  return 0;
}

process.exitCode = main();
