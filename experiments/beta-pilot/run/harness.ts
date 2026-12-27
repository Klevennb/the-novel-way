import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { unstable_startWorker } from "wrangler";
import { PilotClient, expectOk, type Fetcher } from "../client/pilot-client";

const CONFIG = fileURLToPath(new URL("../wrangler.jsonc", import.meta.url));
/** Kept out of version control; the deployment holds the same value as a secret. */
export const SECRET_FILE = fileURLToPath(
  new URL("../.pilot-secret", import.meta.url),
);

export interface PilotTarget {
  /** `local` runs Miniflare in this process; `remote` is the deployment. */
  kind: "local" | "remote";
  base: string;
  secret: string;
  fetcher: Fetcher;
  client(): PilotClient;
  dispose(): Promise<void>;
}

function remoteSecret(): string {
  const fromEnv = process.env.PILOT_SECRET;
  if (fromEnv) return fromEnv;
  if (existsSync(SECRET_FILE)) return readFileSync(SECRET_FILE, "utf8").trim();
  throw new Error(
    "Set PILOT_SECRET or create experiments/beta-pilot/.pilot-secret for a remote run.",
  );
}

/** Target the deployment when PILOT_URL is set, otherwise a fresh local Worker. */
export async function startPilot(): Promise<PilotTarget> {
  const remote = process.env.PILOT_URL;
  if (remote) {
    const secret = remoteSecret();
    const fetcher: Fetcher = (url, init) => fetch(url, init);
    const target: PilotTarget = {
      kind: "remote",
      base: remote.replace(/\/$/, ""),
      secret,
      fetcher,
      client: () => new PilotClient(target.base, secret, fetcher),
      dispose: async () => {},
    };
    return target;
  }
  const secret = randomBytes(24).toString("base64url");
  const worker = await unstable_startWorker({
    config: CONFIG,
    bindings: {
      PILOT_SECRET: { type: "plain_text", value: secret },
      FAULTS: { type: "plain_text", value: "enabled" },
    },
    dev: {
      server: { port: 0 },
      inspector: false,
      persist: false,
      logLevel: "warn",
    },
  });
  await worker.ready;
  const fetcher: Fetcher = async (url, init) => {
    const response = await worker.fetch(
      url,
      init as Parameters<typeof worker.fetch>[1],
    );
    return new Response(await response.arrayBuffer(), {
      status: response.status,
      headers: Object.fromEntries(response.headers.entries()),
    });
  };
  const target: PilotTarget = {
    kind: "local",
    base: "http://pilot.local",
    secret,
    fetcher,
    client: () => new PilotClient(target.base, secret, fetcher),
    dispose: () => worker.dispose(),
  };
  await applySchema(target);
  return target;
}

export async function applySchema(target: PilotTarget) {
  expectOk(
    await target.client().call("schema", "POST", "/pilot/schema"),
    "Applying the schema",
  );
}

/** Create a round and personal invitations for `readers` readers. */
export async function newRound(
  client: PilotClient,
  name: string,
  readers: number,
) {
  const { roundId, authorKey } = expectOk(
    await client.call<{ roundId: string; authorKey: string }>(
      "create round",
      "POST",
      "/rounds",
      {
        body: JSON.stringify({ name }),
        type: "application/json",
      },
    ),
    "Creating a round",
  );
  const tokens: string[] = [];
  for (let index = 0; index < readers; index++) {
    const { token } = expectOk(
      await client.call<{ token: string }>(
        "invite reader",
        "POST",
        `/rounds/${roundId}/readers`,
        {
          credential: authorKey,
          body: JSON.stringify({ name: `Reader ${index + 1}` }),
          type: "application/json",
        },
      ),
      "Inviting a reader",
    );
    tokens.push(token);
  }
  return { roundId, authorKey, tokens };
}
