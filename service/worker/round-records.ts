import type { SharedRound } from "../../src/features/beta-reading/sharing-contract";
import type { D1Database } from "./bindings";

/** Where a round request points: its book, round and, for parts, a hash. */
export interface RoundParams {
  bookId: string;
  roundId: string;
  sha256: string;
}

/** A round with its first version's dates and counts, as the author sees it. */
const ROUND_SELECT = `SELECT r.id AS id, r.name AS name, r.state AS state,
  r.created_at AS createdAt, v.published_at AS publishedAt,
  r.closed_at AS closedAt, COALESCE(v.chapters, 0) AS chapters,
  COALESCE(v.words, 0) AS words, COALESCE(v.pictures, 0) AS pictures,
  (SELECT count(*) FROM readers WHERE round_id = r.id) AS readers
  FROM rounds r LEFT JOIN versions v ON v.round_id = r.id AND v.number = 1`;

/** Every round of one book, oldest first. */
export async function bookRounds(
  db: D1Database,
  bookId: string,
): Promise<SharedRound[]> {
  const { results } = await db
    .prepare(`${ROUND_SELECT} WHERE r.book_id = ? ORDER BY r.created_at, r.id`)
    .bind(bookId)
    .all<SharedRound>();
  return results;
}

/** One round, only if it belongs to this book: another book's is not found. */
export function bookRound(
  db: D1Database,
  bookId: string,
  roundId: string,
): Promise<SharedRound | null> {
  return db
    .prepare(`${ROUND_SELECT} WHERE r.id = ? AND r.book_id = ?`)
    .bind(roundId, bookId)
    .first<SharedRound>();
}

/** Parts the first version names that the round has not fully received. */
export async function missingParts(
  db: D1Database,
  roundId: string,
): Promise<string[]> {
  const { results } = await db
    .prepare(
      `SELECT vp.sha256 AS sha256 FROM version_parts vp
       WHERE vp.round_id = ?1 AND vp.number = 1 AND NOT EXISTS (
         SELECT 1 FROM round_parts rp WHERE rp.round_id = ?1 AND rp.sha256 = vp.sha256)
       ORDER BY vp.kind, vp.sha256`,
    )
    .bind(roundId)
    .all<{ sha256: string }>();
  return results.map((row) => row.sha256);
}

/** Whether another published round of the book already uses this name. */
export async function nameTaken(
  db: D1Database,
  bookId: string,
  nameKey: string,
  roundId: string,
): Promise<boolean> {
  const row = await db
    .prepare(
      `SELECT 1 AS taken FROM rounds WHERE book_id = ? AND name_key = ?
       AND id <> ? AND state IN ('open', 'closed')`,
    )
    .bind(bookId, nameKey, roundId)
    .first();
  return !!row;
}

/** KV key for a round's picture: scoped to the round, never shared across rounds. */
export const pictureKey = (roundId: string, sha256: string) =>
  `rounds/${roundId}/${sha256}`;
