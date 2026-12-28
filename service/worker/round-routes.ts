import { grantedBook, type Context } from "./access-routes";
import { json, partResponse, Refusal } from "./http";
import { bookRound, pictureKey, type RoundParams } from "./round-records";

/**
 * Close an open round. Readers lose all access, including withdrawal; the
 * author keeps the record. Closing again is harmless. A round already past
 * its deadline is left as it is, so it keeps closing at its deadline.
 */
export async function closeRound(context: Context, params: RoundParams) {
  const { db, now } = context;
  await grantedBook(context, params.bookId);
  await db
    .prepare(
      `UPDATE rounds SET state = 'closed', closed_at = ?3
       WHERE id = ?1 AND book_id = ?2 AND state = 'open'
       AND (closes_at IS NULL OR closes_at > ?3)`,
    )
    .bind(params.roundId, params.bookId, now)
    .run();
  const round = await bookRound(db, params.bookId, params.roundId, context.now);
  if (!round) throw new Refusal("no-round");
  if (round.state !== "closed") throw new Refusal("round-unpublished");
  return json(200, { round });
}

/**
 * Remove a round that was never published. It is marked first, so it can no
 * longer be published while its pictures are being deleted; an interrupted
 * discard is finished by repeating it.
 */
export async function discardRound(context: Context, params: RoundParams) {
  const { db } = context;
  const { roundId, bookId } = params;
  await grantedBook(context, bookId);
  await db
    .prepare(
      `UPDATE rounds SET state = 'discarding'
       WHERE id = ? AND book_id = ? AND state = 'uploading'`,
    )
    .bind(roundId, bookId)
    .run();
  const round = await bookRound(db, bookId, roundId, context.now);
  if (!round) throw new Refusal("no-round");
  if (round.state !== "discarding") throw new Refusal("round-published");
  const { results } = await db
    .prepare(
      "SELECT sha256 FROM round_parts WHERE round_id = ? AND kind = 'picture'",
    )
    .bind(roundId)
    .all<{ sha256: string }>();
  for (const { sha256 } of results)
    await context.pictures.delete(pictureKey(roundId, sha256));
  await db.batch(
    [
      "DELETE FROM round_parts WHERE round_id = ?",
      "DELETE FROM version_parts WHERE round_id = ?",
      "DELETE FROM versions WHERE round_id = ?",
      "DELETE FROM rounds WHERE id = ? AND state = 'discarding'",
    ].map((sql) => db.prepare(sql).bind(roundId)),
  );
  return json(200, { discarded: roundId });
}

/** The author's record of a round: its summary and confirmed manifest. */
export async function roundRecord(context: Context, params: RoundParams) {
  const { db } = context;
  await grantedBook(context, params.bookId);
  const round = await bookRound(db, params.bookId, params.roundId, context.now);
  const version = await db
    .prepare("SELECT manifest FROM versions WHERE round_id = ? AND number = 1")
    .bind(params.roundId)
    .first<{ manifest: string }>();
  if (!round || !version || round.state === "discarding")
    throw new Refusal("no-round");
  return json(200, {
    round,
    manifest: JSON.parse(version.manifest) as unknown,
  });
}

/**
 * One stored part, for the author. A part is found only through its own
 * round of the caller's book: no grant reads another book's or round's parts.
 */
export async function readPart(context: Context, params: RoundParams) {
  const { db } = context;
  await grantedBook(context, params.bookId);
  const part = await db
    .prepare(
      `SELECT rp.kind AS kind, rp.media_type AS mediaType, rp.body AS body
       FROM round_parts rp JOIN rounds r ON r.id = rp.round_id
       WHERE r.id = ? AND r.book_id = ? AND rp.sha256 = ?
       AND r.state IN ('uploading', 'open', 'closed')`,
    )
    .bind(params.roundId, params.bookId, params.sha256)
    .first<{ kind: string; mediaType: string; body: string | null }>();
  if (!part) throw new Refusal("no-round");
  if (part.kind === "chapter")
    return partResponse(part.body ?? "", part.mediaType);
  const bytes = await context.pictures.get(
    pictureKey(params.roundId, params.sha256),
    "arrayBuffer",
  );
  if (!bytes) throw new Refusal("unavailable");
  return partResponse(bytes, part.mediaType);
}
