import { roundAt } from "../../src/features/beta-reading/round-deadline";
import {
  generalSummarySchema,
  type SharedRound,
} from "../../src/features/beta-reading/sharing-contract";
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
  r.closed_at AS closedAt, r.closes_at AS closesAt,
  r.reopened_at AS reopenedAt, COALESCE(v.chapters, 0) AS chapters,
  COALESCE(v.words, 0) AS words, COALESCE(v.pictures, 0) AS pictures,
  (SELECT count(*) FROM readers WHERE round_id = r.id) AS readers,
  (SELECT count(*) FROM access_request_status WHERE round_id = r.id AND status = 'pending') AS pending,
  g.revision, g.reader_limit AS readerLimit, g.paused, g.admitted, g.approval
  FROM rounds r LEFT JOIN versions v ON v.round_id = r.id AND v.number = 1
  LEFT JOIN current_general_links g ON g.round_id = r.id`;

type RoundRow = Omit<SharedRound, "general"> & {
  revision: number | null;
  readerLimit: number | null;
  paused: number | null;
  admitted: number | null;
  approval: number | null;
  pending: number;
};

function summary({
  revision,
  readerLimit,
  paused,
  admitted,
  approval,
  pending,
  ...round
}: RoundRow): SharedRound {
  if (revision === null) return round;
  const general = generalSummarySchema.parse({
    revision,
    limit: readerLimit,
    paused: paused === 1,
    approval: approval === 1 || undefined,
    admitted,
  });
  return { ...round, general, pendingRequests: pending || undefined };
}

/** Every round of one book, oldest first, as it stands at `now`. */
export async function bookRounds(
  db: D1Database,
  bookId: string,
  now: string,
): Promise<SharedRound[]> {
  const { results } = await db
    .prepare(`${ROUND_SELECT} WHERE r.book_id = ? ORDER BY r.created_at, r.id`)
    .bind(bookId)
    .all<RoundRow>();
  return results.map((round) => roundAt(summary(round), now));
}

/**
 * One round as stored, only if it belongs to this book: another book's is
 * not found. A conditional change compares against these stored values.
 */
export async function storedRound(
  db: D1Database,
  bookId: string,
  roundId: string,
): Promise<SharedRound | null> {
  const row = await db
    .prepare(`${ROUND_SELECT} WHERE r.id = ? AND r.book_id = ?`)
    .bind(roundId, bookId)
    .first<RoundRow>();
  return row && summary(row);
}

/** One round of this book as it stands at `now`: past its deadline, closed. */
export async function bookRound(
  db: D1Database,
  bookId: string,
  roundId: string,
  now: string,
): Promise<SharedRound | null> {
  const round = await storedRound(db, bookId, roundId);
  return round && roundAt(round, now);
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
