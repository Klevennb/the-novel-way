import {
  boundedBody,
  boundedJson,
  bytes,
  HttpError,
  json,
  LIMITS,
  newCredential,
  PICTURE_TYPES,
  SHA256,
  sha256Hex,
  type Context,
} from "./http";
import { roundRequestSchema, versionManifestSchema } from "./schema";

interface RoundRow {
  id: string;
  author_hash: string;
  state: string;
}

const pictureKey = (roundId: string, sha: string) => `p/${roundId}/${sha}`;
const now = () => new Date().toISOString();

/** Load the round and prove the caller holds its author key. */
async function ownRound(context: Context): Promise<RoundRow> {
  const [roundId] = context.params;
  if (!context.credential) throw new HttpError(401, "author-key-required");
  const [round] = await context.storage.query<RoundRow>(
    "SELECT id, author_hash, state FROM rounds WHERE id = ?",
    roundId,
  );
  // The same answer for a missing round and a wrong key reveals nothing.
  if (!round || round.author_hash !== (await sha256Hex(context.credential)))
    throw new HttpError(404, "round-not-found");
  return round;
}

function requireHash(value: string | undefined): string {
  if (!value || !SHA256.test(value)) throw new HttpError(400, "invalid-hash");
  return value;
}

export async function createRound(context: Context) {
  const parsed = roundRequestSchema.safeParse(
    await boundedJson(context.request, LIMITS.manifestBytes),
  );
  if (!parsed.success) throw new HttpError(400, "invalid-round");
  const id = crypto.randomUUID();
  const authorKey = newCredential();
  await context.storage.write([
    "INSERT INTO rounds (id, author_hash, name, state, created_at) VALUES (?, ?, ?, 'active', ?)",
    id,
    await sha256Hex(authorKey),
    parsed.data.name,
    now(),
  ]);
  return json(context.storage, { roundId: id, authorKey }, 201);
}

export async function addReader(context: Context) {
  const round = await ownRound(context);
  const parsed = roundRequestSchema.safeParse(
    await boundedJson(context.request, LIMITS.manifestBytes),
  );
  if (!parsed.success) throw new HttpError(400, "invalid-reader");
  const token = newCredential();
  await context.storage.write([
    "INSERT INTO readers (token_hash, round_id, name) VALUES (?, ?, ?)",
    await sha256Hex(token),
    round.id,
    parsed.data.name,
  ]);
  return json(context.storage, { token }, 201);
}

export async function putChapter(context: Context) {
  const round = await ownRound(context);
  const sha = requireHash(context.params[1]);
  const body = await boundedBody(context.request, LIMITS.chapterBytes);
  if ((await sha256Hex(body)) !== sha)
    throw new HttpError(400, "hash-mismatch");
  const text = new TextDecoder("utf-8", { fatal: true }).decode(body);
  await context.storage.write([
    "INSERT OR IGNORE INTO chapters (round_id, sha256, body) VALUES (?, ?, ?)",
    round.id,
    sha,
    text,
  ]);
  return json(context.storage, { stored: sha });
}

export async function putPicture(context: Context) {
  const round = await ownRound(context);
  const sha = requireHash(context.params[1]);
  const type = context.request.headers.get("content-type") ?? "";
  if (!PICTURE_TYPES.some((allowed) => allowed === type))
    throw new HttpError(415, "unsupported-picture");
  const [existing] = await context.storage.query<{ sha256: string }>(
    "SELECT sha256 FROM pictures WHERE round_id = ? AND sha256 = ?",
    round.id,
    sha,
  );
  // A retried or repeated picture costs one read, not another KV write.
  if (existing) return json(context.storage, { stored: sha, existing: true });
  const body = await boundedBody(context.request, LIMITS.pictureBytes);
  if ((await sha256Hex(body)) !== sha)
    throw new HttpError(400, "hash-mismatch");
  // The row is written only after KV holds the bytes, so it means "complete".
  await context.storage.putPicture(pictureKey(round.id, sha), body);
  await context.storage.write([
    "INSERT OR IGNORE INTO pictures (round_id, sha256, size, media_type) VALUES (?, ?, ?, ?)",
    round.id,
    sha,
    body.byteLength,
    type,
  ]);
  return json(context.storage, { stored: sha, existing: false });
}

/** Parts the manifest names that this round has not fully received. */
async function missingParts(
  context: Context,
  roundId: string,
  hashes: string[],
  table: "chapters" | "pictures",
) {
  if (!hashes.length) return [];
  const rows = await context.storage.query<{ value: string }>(
    `SELECT value FROM json_each(?) WHERE value NOT IN (SELECT sha256 FROM ${table} WHERE round_id = ?)`,
    JSON.stringify(hashes),
    roundId,
  );
  return rows.map((row) => row.value);
}

/**
 * Publish a version only when every chapter and picture it names is stored.
 * The version row, and readers' access to its parts, appear in one batch, so
 * an interrupted upload is never partly visible.
 */
export async function publishVersion(context: Context) {
  const round = await ownRound(context);
  if (round.state !== "active") throw new HttpError(409, "round-closed");
  const parsed = versionManifestSchema.safeParse(
    await boundedJson(context.request, LIMITS.manifestBytes),
  );
  if (!parsed.success) throw new HttpError(400, "invalid-manifest");
  const manifest = parsed.data;
  const chapterHashes = [...new Set(manifest.chapters.map((c) => c.sha256))];
  const missing = {
    chapters: await missingParts(context, round.id, chapterHashes, "chapters"),
    pictures: await missingParts(
      context,
      round.id,
      manifest.pictures,
      "pictures",
    ),
  };
  if (missing.chapters.length || missing.pictures.length)
    throw new HttpError(409, "incomplete-version", { missing });
  const [latest] = await context.storage.query<{ number: number | null }>(
    "SELECT MAX(number) AS number FROM versions WHERE round_id = ?",
    round.id,
  );
  const number = (latest?.number ?? 0) + 1;
  const parts = JSON.stringify([...chapterHashes, ...manifest.pictures]);
  await context.storage.write(
    [
      "INSERT INTO versions (round_id, number, manifest, published_at) VALUES (?, ?, ?, ?)",
      round.id,
      number,
      JSON.stringify(manifest),
      now(),
    ],
    [
      "INSERT OR IGNORE INTO published_parts (round_id, sha256) SELECT ?, value FROM json_each(?)",
      round.id,
      parts,
    ],
  );
  return json(context.storage, { version: number }, 201);
}

const FEEDBACK_PAGE = 200;

/** Feedback after a sequence number, in arrival order, one page at a time. */
export async function listFeedback(context: Context) {
  const round = await ownRound(context);
  const after = Number(context.url.searchParams.get("after") ?? "0");
  if (!Number.isSafeInteger(after) || after < 0)
    throw new HttpError(400, "invalid-cursor");
  const rows = await context.storage.query<{
    seq: number;
    version: number;
    body: string;
    received_at: string;
    reader_hash: string;
  }>(
    "SELECT seq, version, body, received_at, reader_hash FROM feedback WHERE round_id = ? AND seq > ? ORDER BY seq LIMIT ?",
    round.id,
    after,
    FEEDBACK_PAGE,
  );
  return json(context.storage, {
    feedback: rows.map((row) => ({
      seq: row.seq,
      version: row.version,
      reader: row.reader_hash.slice(0, 16),
      receivedAt: row.received_at,
      submission: JSON.parse(row.body) as unknown,
    })),
    complete: rows.length < FEEDBACK_PAGE,
  });
}

export async function getVersions(context: Context) {
  const round = await ownRound(context);
  const rows = await context.storage.query<{
    number: number;
    manifest: string;
    published_at: string;
  }>(
    "SELECT number, manifest, published_at FROM versions WHERE round_id = ? ORDER BY number",
    round.id,
  );
  return json(context.storage, {
    state: round.state,
    versions: rows.map((row) => ({
      number: row.number,
      publishedAt: row.published_at,
      manifest: JSON.parse(row.manifest) as unknown,
    })),
  });
}

export async function getOwnChapter(context: Context) {
  const round = await ownRound(context);
  const [row] = await context.storage.query<{ body: string }>(
    "SELECT body FROM chapters WHERE round_id = ? AND sha256 = ?",
    round.id,
    requireHash(context.params[1]),
  );
  if (!row) throw new HttpError(404, "chapter-not-found");
  return bytes(
    context.storage,
    new TextEncoder().encode(row.body).buffer,
    "application/json",
  );
}

export async function getOwnPicture(context: Context) {
  const round = await ownRound(context);
  const sha = requireHash(context.params[1]);
  const [row] = await context.storage.query<{ media_type: string }>(
    "SELECT media_type FROM pictures WHERE round_id = ? AND sha256 = ?",
    round.id,
    sha,
  );
  const body =
    row && (await context.storage.getPicture(pictureKey(round.id, sha)));
  if (!row || !body) throw new HttpError(404, "picture-not-found");
  return bytes(context.storage, body, row.media_type);
}

export async function closeRound(context: Context) {
  const round = await ownRound(context);
  await context.storage.write([
    "UPDATE rounds SET state = 'closed' WHERE id = ?",
    round.id,
  ]);
  return json(context.storage, { state: "closed" });
}

/**
 * Remove the online copy after the author has verified a local archive.
 * Pictures go first: if a KV delete fails, the rows still describe them and
 * the author can retry without orphaning bytes.
 */
export async function removeRound(context: Context) {
  const round = await ownRound(context);
  if (round.state !== "closed")
    throw new HttpError(409, "close-before-removal");
  const pictures = await context.storage.query<{ sha256: string }>(
    "SELECT sha256 FROM pictures WHERE round_id = ?",
    round.id,
  );
  for (const picture of pictures)
    await context.storage.deletePicture(pictureKey(round.id, picture.sha256));
  await context.storage.write(
    ...[
      "feedback",
      "readers",
      "published_parts",
      "versions",
      "pictures",
      "chapters",
    ].map((table): [string, string] => [
      `DELETE FROM ${table} WHERE round_id = ?`,
      round.id,
    ]),
    ["DELETE FROM rounds WHERE id = ?", round.id],
  );
  return json(context.storage, { removed: true });
}

export { pictureKey };
