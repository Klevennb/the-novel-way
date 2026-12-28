import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { unstable_startWorker } from "wrangler";

const SERVICE = fileURLToPath(new URL("..", import.meta.url));
const CONFIG = path.join(SERVICE, "wrangler.jsonc");
/** The real service on a clock the tests can move. */
const CLOCK_WORKER = path.join(SERVICE, "tests", "clock-worker.ts");
const WRANGLER = fileURLToPath(
  new URL("../../node_modules/wrangler/bin/wrangler.js", import.meta.url),
);
const ISSUE_CODES = path.join(SERVICE, "cli", "issue-codes.mjs");
export const APP_ORIGIN = "http://127.0.0.1:4174";

export interface ServiceUnderTest {
  /** The service's real HTTP address, as a browser would use it. */
  url: string;
  /** Issue codes with the operator's command, against this service's database. */
  issueCodes(count: number): string[];
  /** Run SQL directly, as an operator might, to seed or inspect state. */
  sql(command: string): unknown[];
  /** Stop the service's clock at `now`; null lets it run on real time. */
  setClock(now: string | null): Promise<void>;
  dispose(): Promise<void>;
}

function run(args: string[]) {
  const result = spawnSync(process.execPath, args, { encoding: "utf8" });
  if (result.status !== 0)
    throw new Error(`Command failed: ${result.stderr || result.stdout}`);
  return result.stdout;
}

/** A fresh local service: its own D1 state, migrated, behind a real port. */
export async function startService(): Promise<ServiceUnderTest> {
  const persist = mkdtempSync(path.join(tmpdir(), "novelway-sharing-"));
  const d1 = ["d1", "--config", CONFIG];
  run([
    WRANGLER,
    ...d1,
    "migrations",
    "apply",
    "DB",
    "--local",
    "--persist-to",
    persist,
  ]);
  const worker = await unstable_startWorker({
    config: CONFIG,
    entrypoint: CLOCK_WORKER,
    dev: {
      server: { port: 0 },
      inspector: false,
      persist,
      logLevel: "warn",
    },
  });
  await worker.ready;
  const url = (await worker.url).href;
  return {
    url,
    issueCodes(count) {
      const output = run([
        ISSUE_CODES,
        "--local",
        "--persist-to",
        persist,
        "--count",
        String(count),
        "--label",
        "service test",
      ]);
      return output.match(/^[0-9A-Z]{5}(?:-[0-9A-Z]{5}){3}$/gm) ?? [];
    },
    sql(command) {
      const output = run([
        WRANGLER,
        ...d1,
        "execute",
        "DB",
        "--local",
        "--persist-to",
        persist,
        "--json",
        "--command",
        command,
      ]);
      const [first] = JSON.parse(output) as { results: unknown[] }[];
      return first?.results ?? [];
    },
    async setClock(now) {
      const response = await fetch(new URL("__test/clock", url), {
        method: "PUT",
        body: JSON.stringify({ now }),
      });
      if (response.status !== 204)
        throw new Error(`The service clock was not set: ${response.status}`);
    },
    async dispose() {
      await worker.dispose();
      rmSync(persist, { recursive: true, force: true });
    },
  };
}
