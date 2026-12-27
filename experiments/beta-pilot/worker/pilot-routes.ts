import type { Env } from "./bindings";
import { HttpError, json, type Context } from "./http";
import { SCHEMA } from "./schema";

/** Per-invocation bounds below the Free plan's 1,000 D1 queries and KV operations. */
const BURN_LIMITS = {
  "kv-write": 500,
  "d1-write": 50_000,
  "d1-read": 200,
} as const;
type BurnKind = keyof typeof BURN_LIMITS;

export async function applySchema(context: Context) {
  await context.storage.write(...SCHEMA.map((sql): [string] => [sql]));
  return json(context.storage, { tables: SCHEMA.length });
}

export const ping = (context: Context) => json(context.storage, { ok: true });

function burnCount(context: Context, kind: BurnKind): number {
  const count = Number(context.url.searchParams.get("n") ?? "0");
  if (!Number.isSafeInteger(count) || count < 1 || count > BURN_LIMITS[kind])
    throw new HttpError(400, "invalid-count", { max: BURN_LIMITS[kind] });
  return count;
}

/**
 * Deliberately spend one daily allowance, so the exhaustion run can observe
 * the platform's real refusal. Disabled unless the deployment sets BURN.
 */
export async function burn(context: Context, env: Env) {
  if (env.BURN !== "enabled") throw new HttpError(404, "not-found");
  const kind = context.params[0] as BurnKind;
  if (!(kind in BURN_LIMITS)) throw new HttpError(404, "not-found");
  const count = burnCount(context, kind);
  if (kind === "kv-write")
    for (let index = 0; index < count; index++)
      await context.storage.putPicture(`burn/${crypto.randomUUID()}`, "x");
  else if (kind === "d1-write")
    await context.storage.write([
      `WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM c WHERE x < ?)
       INSERT INTO burn (x) SELECT x FROM c`,
      count,
    ]);
  // An unindexed count reads every row of the table.
  else
    for (let index = 0; index < count; index++)
      await context.storage.query("SELECT COUNT(*) AS n FROM burn");
  return json(context.storage, { kind, count });
}
