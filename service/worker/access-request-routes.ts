import {
  applicationSchema,
  decisionSchema,
  pendingRequestsSchema,
  requestStatusSchema,
} from "../../src/features/beta-reading/access-request-contract";
import { grantedBook, type Context } from "./access-routes";
import { linkHash, offer } from "./general-routes";
import { body, json, Refusal, sha256Hex } from "./http";
import { requireOpen } from "./reader-routes";
import { bookRound, type RoundParams } from "./round-records";

/** Only the applicant's own credential can retrieve this answer. */
export async function checkRequest({ db, request, now }: Context) {
  const row = await db
    .prepare(
      `SELECT r.id AS roundId, r.state, r.closes_at AS closesAt, a.status
     FROM access_request_status a JOIN rounds r ON r.id = a.round_id
     WHERE a.credential_hash = ?`,
    )
    .bind(await linkHash(request))
    .first<{
      roundId: string;
      state: string;
      closesAt: string | null;
      status: string;
    }>();
  const { roundId, status } = requireOpen(row, now);
  return json(200, requestStatusSchema.parse({ roundId, status }));
}

export async function applyForAccess(context: Context) {
  const { db, request, now } = context;
  const link = await linkHash(request);
  const { credential, name, introduction } = await body(
    request,
    applicationSchema,
  );
  const hash = await sha256Hex(credential);
  if (hash === link) throw new Refusal("invalid-request");
  const [insert, check] = await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO access_requests
        (id, round_id, credential_hash, name, introduction, requested_at)
       SELECT ?1, r.id, ?2, ?3, ?4, ?5
       FROM current_general_links g JOIN rounds r ON r.id = g.round_id
       WHERE g.credential_hash = ?6 AND g.approval = 1 AND g.paused = 0
         AND g.admitted < g.reader_limit AND r.state = 'open'
         AND (r.closes_at IS NULL OR r.closes_at > ?5)
         AND NOT EXISTS (SELECT 1 FROM readers WHERE credential_hash = ?2)`,
      )
      .bind(crypto.randomUUID(), hash, name, introduction, now, link),
    // A retry can recover the original result, but never edit the submitted details.
    db
      .prepare(
        `SELECT a.round_id AS roundId, a.status FROM access_request_status a
       JOIN general_links g ON g.round_id = a.round_id JOIN rounds r ON r.id = a.round_id
       WHERE g.credential_hash = ? AND a.credential_hash = ? AND a.name = ? AND a.introduction = ?
         AND r.state = 'open' AND (r.closes_at IS NULL OR r.closes_at > ?)`,
      )
      .bind(link, hash, name, introduction, now),
  ]);
  const result = check?.results[0];
  if (result)
    return json(
      insert?.meta.changes ? 201 : 200,
      requestStatusSchema.parse(result),
    );
  const { state, approval } = await offer(context, link);
  if (state !== "open") throw new Refusal(`link-${state}`);
  throw new Refusal(approval ? "request-changed" : "link-changed");
}

export async function pendingRequests(
  context: Context,
  { bookId, roundId }: RoundParams,
) {
  await grantedBook(context, bookId);
  const { db, now } = context;
  if (!(await bookRound(db, bookId, roundId, now)))
    throw new Refusal("no-round");
  const { results } = await db
    .prepare(
      `SELECT a.id AS requestId, a.name, a.introduction, a.requested_at AS requestedAt
     FROM access_request_status a JOIN rounds r ON r.id = a.round_id
     WHERE r.book_id = ? AND r.id = ? AND a.status = 'pending'
     ORDER BY a.requested_at, a.id`,
    )
    .bind(bookId, roundId)
    .all();
  return json(200, pendingRequestsSchema.parse(results));
}

// A decision changes one row. Approval creates the reader itself, so it can
// never be recorded without a place or race a decline on the same request.
const APPROVE = `INSERT OR IGNORE INTO readers
  (id, round_id, version, name, credential_hash, invited_at, pseudonym)
  SELECT ?5, r.id, v.number, a.name, a.credential_hash, ?4, 'Reader ' || (g.admitted + 1)
  FROM access_request_status a JOIN rounds r ON a.round_id = r.id
  JOIN current_general_links g ON g.round_id = r.id
  JOIN versions v ON v.round_id = r.id AND v.number = 1
  WHERE a.id = ?1 AND r.id = ?2 AND r.book_id = ?3 AND a.status = 'pending'
    AND r.state = 'open' AND (r.closes_at IS NULL OR r.closes_at > ?4)
    AND g.admitted < g.reader_limit AND v.published_at IS NOT NULL`;

const DECLINE = `UPDATE access_requests SET declined_at = ?4
  WHERE id = ?1 AND round_id = ?2 AND declined_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM readers i WHERE i.credential_hash = access_requests.credential_hash)
    AND EXISTS (SELECT 1 FROM rounds WHERE id = ?2 AND book_id = ?3
      AND state = 'open' AND (closes_at IS NULL OR closes_at > ?4))`;

export async function decideRequest(
  context: Context,
  { bookId, roundId }: RoundParams,
) {
  await grantedBook(context, bookId);
  const { db, request, now } = context;
  const { requestId, decision } = await body(request, decisionSchema);
  const change =
    decision === "approved"
      ? db
          .prepare(APPROVE)
          .bind(requestId, roundId, bookId, now, crypto.randomUUID())
      : db.prepare(DECLINE).bind(requestId, roundId, bookId, now);
  const [, check] = await db.batch([
    change,
    db
      .prepare(
        `SELECT a.status, g.admitted >= g.reader_limit AS full
       FROM access_request_status a JOIN rounds r ON a.round_id = r.id
       JOIN current_general_links g ON g.round_id = r.id
       WHERE a.id = ? AND r.id = ? AND r.book_id = ?
         AND r.state = 'open' AND (r.closes_at IS NULL OR r.closes_at > ?)`,
      )
      .bind(requestId, roundId, bookId, now),
  ]);
  const row = check?.results[0];
  if (!row || typeof row !== "object" || !("status" in row)) {
    const round = await bookRound(db, bookId, roundId, now);
    if (round?.state === "closed") throw new Refusal("round-closed");
    throw new Refusal("not-found");
  }
  if (row.status === decision) return json(200, { requestId, decision });
  if (row.status === "pending" && "full" in row && row.full)
    throw new Refusal("link-full");
  throw new Refusal("request-changed");
}
