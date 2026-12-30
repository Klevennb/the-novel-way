import { deadlineReached } from "../../src/features/beta-reading/round-deadline";
import { invitationSchema } from "../../src/features/beta-reading/sharing-contract";
import { grantedBook, type Context } from "./access-routes";
import { bearer, body, json, partResponse, Refusal, sha256Hex } from "./http";
import { pictureKey, type RoundParams } from "./round-records";

/** A retry after a lost answer must refer to the same reader and secret. */
export async function inviteReader(
  context: Context,
  { bookId, roundId }: RoundParams,
) {
  const { db, request, now } = context;
  await grantedBook(context, bookId);
  const { readerId, name, credential } = await body(request, invitationSchema);
  const hash = await sha256Hex(credential);
  const [insert, check] = await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO readers
        (id, round_id, version, name, credential_hash, invited_at)
      SELECT ?1, r.id, v.number, ?2, ?3, ?4
      FROM rounds r JOIN versions v ON r.id = v.round_id AND v.number = 1
      WHERE r.id = ?5 AND r.book_id = ?6 AND r.state = 'open'
        AND NOT EXISTS (SELECT 1 FROM access_requests WHERE credential_hash = ?3)
        AND (r.closes_at IS NULL OR r.closes_at > ?4)
        AND v.published_at IS NOT NULL`,
      )
      .bind(readerId, name, hash, now, roundId, bookId),
    db
      .prepare(
        `SELECT r.state, r.closes_at AS closesAt, i.id FROM rounds r LEFT JOIN readers i
        ON i.round_id = r.id AND i.id = ?1 AND i.name = ?2 AND i.credential_hash = ?3
      WHERE r.id = ?4 AND r.book_id = ?5`,
      )
      .bind(readerId, name, hash, roundId, bookId),
  ]);
  const result = check?.results[0];
  if (!result || typeof result !== "object" || !("state" in result))
    throw new Refusal("no-round");
  const state = openState(result, now);
  if (state === "closed") throw new Refusal("round-closed");
  if (state !== "open") throw new Refusal("round-unpublished");
  if (!("id" in result) || result.id !== readerId)
    throw new Refusal("invalid-request");
  return json(insert?.meta.changes ? 201 : 200, { readerId, name });
}

async function readerHash(request: Request) {
  const secret = bearer(request);
  if (!secret) throw new Refusal("no-access");
  return sha256Hex(secret);
}

/** The link alone selects the reader, round and published version. */
const READER_VERSION = `FROM readers i JOIN rounds r ON i.round_id = r.id
  JOIN versions v ON v.round_id = r.id AND v.number = i.version
  AND v.published_at IS NOT NULL`;

/** The round's state at `now`: open only until its deadline. */
function openState(row: { state: unknown; closesAt?: unknown }, now: string) {
  const closesAt = typeof row.closesAt === "string" ? row.closesAt : null;
  return row.state === "open" && deadlineReached(closesAt, now)
    ? "closed"
    : row.state;
}

/**
 * Every reader request passes this check against the service's clock, so a
 * page loaded before closure or the deadline can authorize nothing after it.
 * Later reader actions, such as submitting or withdrawing, must use it too.
 */
export function requireOpen<
  T extends { state: string; closesAt: string | null },
>(row: T | null, now: string): T {
  const state = row && openState(row, now);
  if (state === "closed") throw new Refusal("round-closed");
  if (!row || state !== "open") throw new Refusal("no-access");
  return row;
}

export async function openReading({ db, request, now }: Context) {
  const row = await db
    .prepare(
      `SELECT r.state, r.closes_at AS closesAt, i.id AS readerId, i.name, i.pseudonym,
      EXISTS(SELECT 1 FROM access_requests a WHERE a.credential_hash = i.credential_hash) AS approved,
      r.id AS roundId, r.name AS roundName, v.number AS version, v.manifest
      ${READER_VERSION} WHERE i.credential_hash = ?`,
    )
    .bind(await readerHash(request))
    .first<{
      state: string;
      closesAt: string | null;
      readerId: string;
      pseudonym: string | null;
      approved: number;
      name: string;
      roundId: string;
      roundName: string;
      version: number;
      manifest: string;
    }>();
  const reader = requireOpen(row, now);
  return json(200, {
    readerId: reader.readerId,
    pseudonym: reader.pseudonym ?? undefined,
    approved: reader.approved === 1 || undefined,
    name: reader.name,
    roundId: reader.roundId,
    roundName: reader.roundName,
    version: reader.version,
    closesAt: reader.closesAt,
    manifest: JSON.parse(reader.manifest) as unknown,
  });
}

/** Unknown parts give the same answer whether absent or in another version. */
export async function readerPart(
  { db, pictures, request, now, clock }: Context,
  { sha256 }: RoundParams,
) {
  const hash = await readerHash(request);
  const row = await db
    .prepare(
      `SELECT r.state, r.closes_at AS closesAt, r.id AS roundId, rp.kind,
      rp.media_type AS mediaType, rp.body
    ${READER_VERSION}
    LEFT JOIN version_parts vp ON vp.round_id = r.id AND vp.number = v.number AND vp.sha256 = ?
    LEFT JOIN round_parts rp ON rp.round_id = r.id AND rp.sha256 = vp.sha256
    WHERE i.credential_hash = ?`,
    )
    .bind(sha256, hash)
    .first<{
      state: string;
      closesAt: string | null;
      roundId: string;
      kind: string | null;
      mediaType: string | null;
      body: string | null;
    }>();
  const part = requireOpen(row, now);
  if (!part.kind || !part.mediaType) throw new Refusal("not-found");
  if (part.kind === "chapter")
    return partResponse(part.body ?? "", part.mediaType);
  const bytes = await pictures.get(
    pictureKey(part.roundId, sha256),
    "arrayBuffer",
  );
  // A slow KV read can span a closure or the deadline. Check again, on a
  // fresh reading of the clock, before releasing the bytes.
  requireOpen(
    await db
      .prepare(
        `SELECT r.state, r.closes_at AS closesAt ${READER_VERSION}
        WHERE i.credential_hash = ?`,
      )
      .bind(hash)
      .first<{ state: string; closesAt: string | null }>(),
    clock(),
  );
  if (!bytes) throw new Refusal("unavailable");
  return partResponse(bytes, part.mediaType);
}
