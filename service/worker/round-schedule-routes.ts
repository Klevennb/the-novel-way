import {
  deadlineReached,
  roundAt,
} from "../../src/features/beta-reading/round-deadline";
import {
  deadlineChangeSchema,
  reopenRequestSchema,
  type SharedRound,
} from "../../src/features/beta-reading/sharing-contract";
import { grantedBook, type Context } from "./access-routes";
import { body, json, Refusal } from "./http";
import { bookRound, storedRound, type RoundParams } from "./round-records";

/**
 * Deadline changes and reopening. Each compares the round with what the
 * author saw and changes it in one conditional update against the stored
 * values just read, so a competing change in another window, or the deadline
 * passing meanwhile, leaves the round as it was and reports the conflict. A
 * retry whose change has already been made is answered as a success.
 */

async function current(context: Context, { bookId, roundId }: RoundParams) {
  await grantedBook(context, bookId);
  const stored = await storedRound(context.db, bookId, roundId);
  if (!stored || stored.state === "discarding") throw new Refusal("no-round");
  return { stored, round: roundAt(stored, context.now) };
}

async function answer(context: Context, params: RoundParams, changed: number) {
  if (!changed) throw new Refusal("round-changed");
  const round = await bookRound(
    context.db,
    params.bookId,
    params.roundId,
    context.now,
  );
  if (!round) throw new Refusal("no-round");
  return json(200, { round });
}

const unchanged = (round: SharedRound) => json(200, { round });

/** Set, move or remove the deadline of a round that is still open. */
export async function changeDeadline(context: Context, params: RoundParams) {
  const { closesAt, current: seen } = await body(
    context.request,
    deadlineChangeSchema,
  );
  const { stored, round } = await current(context, params);
  if (round.state === "closed") throw new Refusal("round-closed");
  if (round.state !== "open") throw new Refusal("round-unpublished");
  if (round.closesAt === closesAt) return unchanged(round);
  if (round.closesAt !== seen) throw new Refusal("round-changed");
  if (deadlineReached(closesAt, context.now))
    throw new Refusal("deadline-passed");
  const result = await context.db
    .prepare(
      `UPDATE rounds SET closes_at = ?3
       WHERE id = ?1 AND book_id = ?2 AND state = 'open' AND closes_at IS ?4
       AND (closes_at IS NULL OR closes_at > ?5)`,
    )
    .bind(params.roundId, params.bookId, closesAt, stored.closesAt, context.now)
    .run();
  return answer(context, params, result.meta.changes);
}

/**
 * Reopen a closed round, including one closed by its deadline. Readers keep
 * their invitations and the published copy is unchanged; only the round's
 * state, deadline and reopening time change.
 */
export async function reopenRound(context: Context, params: RoundParams) {
  const { closesAt, closedAt } = await body(
    context.request,
    reopenRequestSchema,
  );
  const { stored, round } = await current(context, params);
  if (round.state === "open") {
    if (round.closesAt === closesAt) return unchanged(round);
    throw new Refusal("round-changed");
  }
  if (round.state !== "closed") throw new Refusal("round-unpublished");
  if (round.closedAt !== closedAt) throw new Refusal("round-changed");
  if (deadlineReached(closesAt, context.now))
    throw new Refusal("deadline-passed");
  const result = await context.db
    .prepare(
      `UPDATE rounds SET state = 'open', closed_at = NULL, closes_at = ?3,
         reopened_at = ?4
       WHERE id = ?1 AND book_id = ?2 AND state = ?5
       AND closed_at IS ?6 AND closes_at IS ?7`,
    )
    .bind(
      params.roundId,
      params.bookId,
      closesAt,
      context.now,
      stored.state,
      stored.closedAt,
      stored.closesAt,
    )
    .run();
  return answer(context, params, result.meta.changes);
}
