import {
  activationRequestSchema,
  enableBookRequestSchema,
  recoverBookRequestSchema,
  replaceKeyRequestSchema,
  type SharedBook,
} from "../../src/features/beta-reading/sharing-contract";
import type { D1Database, KVNamespace } from "./bindings";
import { bearer, body, json, Refusal, sha256Hex } from "./http";
import { bookRounds } from "./round-records";

export interface Context {
  db: D1Database;
  pictures: KVNamespace;
  request: Request;
  /** The service clock when the request arrived. */
  now: string;
  /** The service clock, read again. */
  clock: () => string;
}

async function credentialHash(request: Request, missing: Refusal["code"]) {
  const secret = bearer(request);
  if (!secret) throw new Refusal(missing);
  return sha256Hex(secret);
}

async function activatedInstallation({ db, request }: Context) {
  const hash = await credentialHash(request, "not-activated");
  const row = await db
    .prepare("SELECT 1 AS found FROM installations WHERE credential_hash = ?")
    .bind(hash)
    .first();
  if (!row) throw new Refusal("not-activated");
  return hash;
}

async function sharedBook(
  { db, now }: Context,
  bookId: string,
  enabledAt: string,
): Promise<SharedBook> {
  return { bookId, enabledAt, rounds: await bookRounds(db, bookId, now) };
}

/** The book this grant controls, or a refusal that names no book. */
export async function grantedBook(context: Context, bookId: string) {
  const hash = await credentialHash(context.request, "no-access");
  const row = await context.db
    .prepare(
      `SELECT b.enabled_at AS enabledAt FROM books b
       JOIN book_grants g ON g.book_id = b.id
       WHERE b.id = ? AND g.credential_hash = ?`,
    )
    .bind(bookId, hash)
    .first<{ enabledAt: string }>();
  if (!row) throw new Refusal("no-access");
  return row.enabledAt;
}

/**
 * Redeem a one-time code for this installation. Claiming the code and
 * recording the installation happen in one batch, and only an unredeemed code
 * can be claimed, so concurrent redemptions have exactly one winner. Repeating
 * the request with the same installation credential, after a lost response,
 * succeeds again instead of reporting the code as spent.
 */
export async function redeemCode(context: Context) {
  const { db, request, now } = context;
  const { code, installation } = await body(request, activationRequestSchema);
  const codeHash = await sha256Hex(code);
  const installationHash = await sha256Hex(installation);
  const [claim] = await db.batch([
    db
      .prepare(
        `UPDATE activation_codes SET redeemed_at = ?1, installation_hash = ?2
         WHERE code_hash = ?3 AND redeemed_at IS NULL`,
      )
      .bind(now, installationHash, codeHash),
    db
      .prepare(
        `INSERT OR IGNORE INTO installations (credential_hash, activated_at)
         SELECT ?2, ?1 WHERE EXISTS (
           SELECT 1 FROM activation_codes WHERE code_hash = ?3 AND installation_hash = ?2)`,
      )
      .bind(now, installationHash, codeHash),
  ]);
  if (claim?.meta.changes === 1) return json(201, { activatedAt: now });
  const row = await db
    .prepare(
      `SELECT c.installation_hash AS installation, i.activated_at AS activatedAt
       FROM activation_codes c
       LEFT JOIN installations i ON i.credential_hash = c.installation_hash
       WHERE c.code_hash = ?`,
    )
    .bind(codeHash)
    .first<{ installation: string | null; activatedAt: string | null }>();
  if (!row) throw new Refusal("invalid-code");
  if (row.installation === installationHash && row.activatedAt)
    return json(200, { activatedAt: row.activatedAt });
  throw new Refusal("code-spent");
}

export async function installationStatus(context: Context) {
  const hash = await activatedInstallation(context);
  const row = await context.db
    .prepare(
      "SELECT activated_at AS activatedAt FROM installations WHERE credential_hash = ?",
    )
    .bind(hash)
    .first<{ activatedAt: string }>();
  if (!row) throw new Refusal("not-activated");
  return json(200, row);
}

/**
 * Enable sharing for a book from an activated installation. The browser
 * chooses the book's service ID, recovery key and grant before sending, so a
 * repeated request after a lost response finds the same book and grant. A
 * book has one enabling grant: any other request for its ID is refused.
 */
export async function enableBook(context: Context) {
  const { db, request, now } = context;
  const installation = await activatedInstallation(context);
  const input = await body(request, enableBookRequestSchema);
  const recoveryHash = await sha256Hex(input.recoveryKey);
  const grantHash = await sha256Hex(input.grant);
  const [created] = await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO books (id, portable_id, recovery_hash, enabled_by, enabled_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .bind(
        input.bookId,
        input.portableBookId,
        recoveryHash,
        installation,
        now,
      ),
    db
      .prepare(
        `INSERT OR IGNORE INTO book_grants (credential_hash, book_id, granted_at, source)
         SELECT ?1, ?2, ?3, 'enabled' WHERE EXISTS (
           SELECT 1 FROM books WHERE id = ?2 AND enabled_by = ?4
             AND portable_id = ?5 AND recovery_hash = ?6)
         AND NOT EXISTS (
           SELECT 1 FROM book_grants WHERE book_id = ?2 AND source = 'enabled')`,
      )
      .bind(
        grantHash,
        input.bookId,
        now,
        installation,
        input.portableBookId,
        recoveryHash,
      ),
  ]);
  const row = await db
    .prepare(
      `SELECT b.enabled_at AS enabledAt FROM books b
       JOIN book_grants g ON g.book_id = b.id
       WHERE b.id = ? AND g.credential_hash = ? AND b.enabled_by = ?`,
    )
    .bind(input.bookId, grantHash, installation)
    .first<{ enabledAt: string }>();
  if (!row) throw new Refusal("book-exists");
  return json(
    created?.meta.changes === 1 ? 201 : 200,
    await sharedBook(context, input.bookId, row.enabledAt),
  );
}

export async function bookStatus(context: Context, bookId: string) {
  const enabledAt = await grantedBook(context, bookId);
  return json(200, await sharedBook(context, bookId, enabledAt));
}

/**
 * Give this browser its own grant for a book, in exchange for the book's
 * recovery key. An unknown book and a wrong key get the same answer. A right
 * key for a different book (by portable identity) is refused, so a key never
 * attaches one book's rounds to another book.
 */
export async function recoverBook(context: Context, bookId: string) {
  const { db, request, now } = context;
  const input = await body(request, recoverBookRequestSchema);
  const recoveryHash = await sha256Hex(input.recoveryKey);
  const book = await db
    .prepare(
      "SELECT portable_id AS portableId, recovery_hash AS recoveryHash, enabled_at AS enabledAt FROM books WHERE id = ?",
    )
    .bind(bookId)
    .first<{ portableId: string; recoveryHash: string; enabledAt: string }>();
  if (!book || book.recoveryHash !== recoveryHash)
    throw new Refusal("key-not-recognized");
  if (book.portableId !== input.portableBookId) throw new Refusal("wrong-book");
  const grantHash = await sha256Hex(input.grant);
  const inserted = await db
    .prepare(
      `INSERT OR IGNORE INTO book_grants (credential_hash, book_id, granted_at, source)
       VALUES (?, ?, ?, 'recovered')`,
    )
    .bind(grantHash, bookId, now)
    .run();
  const owner = await db
    .prepare(
      "SELECT book_id AS bookId FROM book_grants WHERE credential_hash = ?",
    )
    .bind(grantHash)
    .first<{ bookId: string }>();
  if (owner?.bookId !== bookId) throw new Refusal("invalid-request");
  return json(
    inserted.meta.changes === 1 ? 201 : 200,
    await sharedBook(context, bookId, book.enabledAt),
  );
}

/** Replace the book's recovery key. Earlier keys stop working; grants remain. */
export async function replaceRecoveryKey(context: Context, bookId: string) {
  await grantedBook(context, bookId);
  const { recoveryKey } = await body(context.request, replaceKeyRequestSchema);
  await context.db
    .prepare(
      "UPDATE books SET recovery_hash = ?, recovery_replaced_at = ? WHERE id = ?",
    )
    .bind(await sha256Hex(recoveryKey), context.now, bookId)
    .run();
  return json(200, { replacedAt: context.now });
}
