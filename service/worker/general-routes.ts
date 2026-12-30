import { z } from "zod";
import {
  generalChangeSchema,
  generalSummarySchema,
  joinRequestSchema,
  type GeneralOffer,
} from "../../src/features/beta-reading/sharing-contract";
import { grantedBook, type Context } from "./access-routes";
import { bearer, body, json, Refusal, sha256Hex } from "./http";
import { requireOpen } from "./reader-routes";
import { bookRound, type RoundParams } from "./round-records";

const savedSettings = generalSummarySchema.extend({
  approval: z
    .union([z.literal(0), z.literal(1)])
    .transform((value) => value === 1),
  paused: z
    .union([z.literal(0), z.literal(1)])
    .transform((value) => value === 1),
  hash: z.string(),
});

/** A replacement appends a new hash. A settings edit advances only the latest row. */
export async function configureGeneral(
  context: Context,
  { bookId, roundId }: RoundParams,
) {
  const { db, request, now } = context;
  await grantedBook(context, bookId);
  const { credential, revision, limit, paused, approval } = await body(
    request,
    generalChangeSchema,
  );
  const hash = credential ? await sha256Hex(credential) : null;
  if (!revision && !hash) throw new Refusal("invalid-request");
  const allowed = `SELECT r.id FROM rounds r
    LEFT JOIN current_general_links g ON g.round_id = r.id
    WHERE r.id = ?1 AND r.book_id = ?2 AND r.state = 'open'
      AND (r.closes_at IS NULL OR r.closes_at > ?3)
      AND COALESCE(g.revision, 0) = ?4 AND COALESCE(g.admitted, 0) <= ?5
      AND (COALESCE(g.approval, 0) = 0 OR ?7 IS NOT NULL)`;
  // An older client must never turn off approval by omitting the option.
  const mode = approval === undefined ? null : Number(approval);
  const change = hash
    ? db
        .prepare(
          `INSERT OR IGNORE INTO general_links
        (round_id, revision, reader_limit, paused, approval, credential_hash)
        SELECT ?1, ?4 + 1, ?5, ?6, COALESCE(?7, 0), ?8 WHERE EXISTS (${allowed})`,
        )
        .bind(roundId, bookId, now, revision, limit, Number(paused), mode, hash)
    : db
        .prepare(
          `UPDATE general_links SET revision = revision + 1,
        reader_limit = ?5, paused = ?6, approval = COALESCE(?7, 0)
        WHERE round_id = ?1 AND revision = ?4 AND EXISTS (${allowed})`,
        )
        .bind(roundId, bookId, now, revision, limit, Number(paused), mode);
  const [written, result] = await db.batch([
    change,
    db
      .prepare(
        `SELECT revision, reader_limit AS "limit", paused, admitted, approval,
      credential_hash AS hash FROM current_general_links WHERE round_id = ?`,
      )
      .bind(roundId),
  ]);
  if (!written?.meta.changes) {
    const round = await bookRound(db, bookId, roundId, now);
    if (!round) throw new Refusal("no-round");
    if (round.state === "closed") throw new Refusal("round-closed");
    if (round.state !== "open") throw new Refusal("round-unpublished");
  }
  // A lost answer may be retried with the same secret and expected revision.
  const row = savedSettings.nullable().parse(result?.results[0] ?? null);
  if (
    !row ||
    row.revision !== revision + 1 ||
    row.limit !== limit ||
    row.paused !== paused ||
    row.approval !== (approval ?? false) ||
    (hash && row.hash !== hash)
  )
    throw new Refusal("round-changed");
  return json(200, {
    revision: revision + 1,
    limit,
    paused,
    admitted: row.admitted,
    approval: row.approval || undefined,
  });
}

export async function linkHash(request: Request) {
  const link = bearer(request);
  if (!link) throw new Refusal("no-access");
  return sha256Hex(link);
}

/** The invitation itself discloses no copy, identity, names or credentials. */
export async function offer(
  { db, now }: Context,
  hash: string,
): Promise<GeneralOffer> {
  const row = await db
    .prepare(
      `SELECT r.id AS roundId, r.state, r.closes_at AS closesAt, g.approval,
       CASE WHEN g.credential_hash <> ?1 THEN 'replaced'
         WHEN g.paused THEN 'paused' WHEN g.admitted >= g.reader_limit THEN 'full'
         ELSE 'open' END AS availability
     FROM general_links l JOIN rounds r ON r.id = l.round_id
     JOIN current_general_links g ON g.round_id = r.id WHERE l.credential_hash = ?1`,
    )
    .bind(hash)
    .first<{
      roundId: string;
      state: string;
      closesAt: string | null;
      availability: GeneralOffer["state"];
      approval: number;
    }>();
  const open = requireOpen(row, now);
  return {
    roundId: open.roundId,
    state: open.availability,
    approval: open.approval === 1 || undefined,
  };
}

export async function inspectGeneral(context: Context) {
  return json(200, await offer(context, await linkHash(context.request)));
}

/** Capacity, current link and deadline are checked by the same write that takes a place. */
export async function joinGeneral(context: Context) {
  const { request, db, now } = context;
  const link = await linkHash(request);
  const { credential, displayName } = await body(request, joinRequestSchema);
  const reader = await sha256Hex(credential);
  if (link === reader) throw new Refusal("invalid-request");
  const [insert, check] = await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO readers
        (id,round_id,version,name,credential_hash,invited_at,pseudonym)
       SELECT ?1, r.id, v.number, COALESCE(NULLIF(?2,''), 'Reader ' || (g.admitted + 1)),
         ?3, ?4, 'Reader ' || (g.admitted + 1)
       FROM current_general_links g JOIN rounds r ON r.id = g.round_id
       JOIN versions v ON v.round_id = r.id AND v.number = 1
       WHERE g.credential_hash = ?5 AND g.paused = 0 AND g.admitted < g.reader_limit
         AND g.approval = 0
         AND NOT EXISTS (SELECT 1 FROM access_requests WHERE credential_hash = ?3)
         AND r.state = 'open' AND (r.closes_at IS NULL OR r.closes_at > ?4)
         AND v.published_at IS NOT NULL`,
      )
      .bind(crypto.randomUUID(), displayName, reader, now, link),
    db
      .prepare(
        `SELECT i.round_id AS roundId FROM readers i
       JOIN general_links l ON i.round_id = l.round_id JOIN rounds r ON r.id = i.round_id
       WHERE l.credential_hash = ? AND i.credential_hash = ? AND i.pseudonym IS NOT NULL
         AND r.state = 'open' AND (r.closes_at IS NULL OR r.closes_at > ?)`,
      )
      .bind(link, reader, now),
  ]);
  const existing = check?.results[0];
  if (existing) return json(insert?.meta.changes ? 201 : 200, existing);
  const { state, approval } = await offer(context, link);
  if (state === "open")
    throw new Refusal(approval ? "link-changed" : "request-changed");
  throw new Refusal(`link-${state}`);
}
