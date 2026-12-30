import {
  CHAPTER_MEDIA_TYPE,
  createRoundRequestSchema,
  MAX_MANIFEST_BYTES,
  roundNameKey,
  type VersionManifest,
} from "../../src/features/beta-reading/sharing-contract";
import { deadlineReached } from "../../src/features/beta-reading/round-deadline";
import { grantedBook, type Context } from "./access-routes";
import { body, bytesBody, json, Refusal, sha256Hex } from "./http";
import {
  bookRound,
  missingParts,
  nameTaken,
  pictureKey,
  type RoundParams,
} from "./round-records";

/** The parts a manifest names, as rows for version_parts. */
const manifestParts = (manifest: VersionManifest) =>
  JSON.stringify([
    ...manifest.chapters.map((chapter) => ({
      sha256: chapter.sha256,
      kind: "chapter",
      mediaType: CHAPTER_MEDIA_TYPE,
      size: chapter.size,
    })),
    ...manifest.pictures.map((picture) => ({
      sha256: picture.sha256,
      kind: "picture",
      mediaType: picture.mediaType,
      size: picture.size,
    })),
  ]);

async function insertRound(
  { db, now }: Context,
  { bookId, roundId }: RoundParams,
  { name, closesAt }: { name: string; closesAt: string | null },
  manifest: VersionManifest,
  manifestText: string,
  manifestHash: string,
) {
  const words = manifest.chapters.reduce(
    (sum, chapter) => sum + chapter.words,
    0,
  );
  await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO rounds
           (id, book_id, name, name_key, state, created_at, closes_at)
         VALUES (?, ?, ?, ?, 'uploading', ?, ?)`,
      )
      .bind(roundId, bookId, name, roundNameKey(name), now, closesAt),
    db
      .prepare(
        `INSERT OR IGNORE INTO versions
           (round_id, number, manifest, manifest_hash, chapters, words, pictures, created_at)
         SELECT ?1, 1, ?2, ?3, ?4, ?5, ?6, ?7 WHERE EXISTS (
           SELECT 1 FROM rounds WHERE id = ?1 AND book_id = ?8 AND name = ?9)`,
      )
      .bind(
        roundId,
        manifestText,
        manifestHash,
        manifest.chapters.length,
        words,
        manifest.pictures.length,
        now,
        bookId,
        name,
      ),
    db
      .prepare(
        `INSERT OR IGNORE INTO version_parts (round_id, number, sha256, kind, media_type, size)
         SELECT ?1, 1, json_extract(value, '$.sha256'), json_extract(value, '$.kind'),
           json_extract(value, '$.mediaType'), json_extract(value, '$.size')
         FROM json_each(?2) WHERE EXISTS (
           SELECT 1 FROM versions WHERE round_id = ?1 AND number = 1 AND manifest_hash = ?3)`,
      )
      .bind(roundId, manifestParts(manifest), manifestHash),
  ]);
}

/**
 * Start a round with its confirmed first version. The browser chooses the
 * round's ID, so repeating the request after a lost answer, with the same
 * name and manifest, finds the same round and reports what is still missing.
 * The same ID with anything different is refused, never merged. The round is
 * invisible to readers until it is published.
 */
export async function createRound(context: Context, params: RoundParams) {
  const { db } = context;
  await grantedBook(context, params.bookId);
  const { name, manifest, closesAt } = await body(
    context.request,
    createRoundRequestSchema,
    MAX_MANIFEST_BYTES,
  );
  const manifestText = JSON.stringify(manifest);
  const manifestHash = await sha256Hex(manifestText);
  const before = await bookRound(
    db,
    params.bookId,
    params.roundId,
    context.now,
  );
  if (!before) {
    if (await nameTaken(db, params.bookId, roundNameKey(name), params.roundId))
      throw new Refusal("round-name-taken");
    if (deadlineReached(closesAt, context.now))
      throw new Refusal("deadline-passed");
    await insertRound(
      context,
      params,
      { name, closesAt },
      manifest,
      manifestText,
      manifestHash,
    );
  }
  const stored = await db
    .prepare(
      `SELECT r.book_id AS bookId, r.name AS name, r.closes_at AS closesAt,
         v.manifest_hash AS manifestHash
       FROM rounds r LEFT JOIN versions v ON v.round_id = r.id AND v.number = 1
       WHERE r.id = ?`,
    )
    .bind(params.roundId)
    .first<{
      bookId: string;
      name: string;
      closesAt: string | null;
      manifestHash: string | null;
    }>();
  // A published round's deadline may have changed since; only an upload
  // still in progress must match the request exactly.
  if (
    stored?.bookId !== params.bookId ||
    stored.name !== name ||
    stored.manifestHash !== manifestHash ||
    (!before?.publishedAt && stored.closesAt !== closesAt)
  )
    throw new Refusal("round-exists");
  const round = await bookRound(db, params.bookId, params.roundId, context.now);
  if (!round) throw new Refusal("no-round");
  return json(before ? 200 : 201, {
    round,
    missing: await missingParts(db, params.roundId),
  });
}

interface PartTarget {
  state: string;
  kind: "chapter" | "picture" | null;
  mediaType: string | null;
  size: number | null;
  stored: number | null;
}

function checkUploadable(part: PartTarget | null) {
  if (!part || part.state === "discarding") throw new Refusal("no-round");
  if (part.state === "closed") throw new Refusal("round-closed");
  if (part.state === "open") throw new Refusal("round-published");
  if (!part.kind || !part.mediaType || !part.size)
    throw new Refusal("invalid-request");
  return { kind: part.kind, mediaType: part.mediaType, size: part.size };
}

/** Insert the part's row only while its round is still uploading. */
const storePartRow = (
  { db, now }: Context,
  { roundId, sha256 }: RoundParams,
  kind: "chapter" | "picture",
  mediaType: string,
  text: string | null,
) =>
  db
    .prepare(
      `INSERT OR IGNORE INTO round_parts (round_id, sha256, kind, media_type, body, stored_at)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6 WHERE EXISTS (
         SELECT 1 FROM rounds WHERE id = ?1 AND state = 'uploading')`,
    )
    .bind(roundId, sha256, kind, mediaType, text, now)
    .run();

const partStored = async ({ db }: Context, { roundId, sha256 }: RoundParams) =>
  !!(await db
    .prepare(
      "SELECT 1 AS found FROM round_parts WHERE round_id = ? AND sha256 = ?",
    )
    .bind(roundId, sha256)
    .first());

function chapterText(bytes: Uint8Array): string {
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    JSON.parse(text);
    return text;
  } catch {
    throw new Refusal("invalid-request");
  }
}

/**
 * Store one part the round's version names, after checking its type, size
 * and hash. A picture's bytes go to KV before its row, so a row always means
 * the part is complete; if the round stopped uploading meanwhile, the bytes
 * are removed again rather than left behind.
 */
export async function putPart(context: Context, params: RoundParams) {
  const { db, request } = context;
  await grantedBook(context, params.bookId);
  const part = await db
    .prepare(
      `SELECT r.state AS state, vp.kind AS kind, vp.media_type AS mediaType,
         vp.size AS size, (SELECT 1 FROM round_parts rp
           WHERE rp.round_id = r.id AND rp.sha256 = ?3) AS stored
       FROM rounds r LEFT JOIN version_parts vp
         ON vp.round_id = r.id AND vp.number = 1 AND vp.sha256 = ?3
       WHERE r.id = ?1 AND r.book_id = ?2`,
    )
    .bind(params.roundId, params.bookId, params.sha256)
    .first<PartTarget>();
  if (part?.stored && part.state !== "discarding")
    return json(200, { stored: params.sha256 });
  const target = checkUploadable(part);
  if (request.headers.get("content-type") !== target.mediaType)
    throw new Refusal("invalid-request");
  const bytes = await bytesBody(request, target.size);
  if (
    bytes.byteLength !== target.size ||
    (await sha256Hex(bytes)) !== params.sha256
  )
    throw new Refusal("invalid-request");
  if (target.kind === "chapter") {
    await storePartRow(
      context,
      params,
      "chapter",
      target.mediaType,
      chapterText(bytes),
    );
  } else {
    const key = pictureKey(params.roundId, params.sha256);
    await context.pictures.put(key, bytes);
    await storePartRow(context, params, "picture", target.mediaType, null);
    if (!(await partStored(context, params)))
      await context.pictures.delete(key);
  }
  if (!(await partStored(context, params))) throw new Refusal("no-round");
  return json(201, { stored: params.sha256 });
}

/**
 * Publish the round's first version. One conditional update opens it only if
 * every part has arrived and no other published round of the book has its
 * name, so readers can never see a partial copy, and a repeat is harmless.
 */
export async function publishRound(context: Context, params: RoundParams) {
  const { db, now } = context;
  await grantedBook(context, params.bookId);
  const [opened] = await db.batch([
    db
      .prepare(
        `UPDATE rounds SET state = 'open'
         WHERE id = ?1 AND book_id = ?2 AND state = 'uploading'
         AND EXISTS (SELECT 1 FROM versions WHERE round_id = ?1 AND number = 1)
         AND NOT EXISTS (
           SELECT 1 FROM version_parts vp WHERE vp.round_id = ?1 AND vp.number = 1
           AND NOT EXISTS (SELECT 1 FROM round_parts rp
             WHERE rp.round_id = ?1 AND rp.sha256 = vp.sha256))
         AND NOT EXISTS (
           SELECT 1 FROM rounds o WHERE o.book_id = ?2 AND o.id <> ?1
           AND o.name_key = rounds.name_key AND o.state IN ('open', 'closed'))`,
      )
      .bind(params.roundId, params.bookId),
    db
      .prepare(
        `UPDATE versions SET published_at = ?2
         WHERE round_id = ?1 AND number = 1 AND published_at IS NULL
         AND EXISTS (SELECT 1 FROM rounds WHERE id = ?1 AND state = 'open')`,
      )
      .bind(params.roundId, now),
  ]);
  const round = await bookRound(db, params.bookId, params.roundId, context.now);
  if (!round || round.state === "discarding") throw new Refusal("no-round");
  if (round.state === "open" || round.state === "closed")
    return json(opened?.meta.changes === 1 ? 201 : 200, { round });
  if ((await missingParts(db, params.roundId)).length)
    throw new Refusal("parts-missing");
  throw new Refusal("round-name-taken");
}
