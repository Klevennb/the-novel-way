import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import {
  APP_ORIGIN,
  startService,
  type ServiceUnderTest,
} from "./service-harness";

let service: ServiceUnderTest;
beforeAll(async () => {
  service = await startService();
});
afterAll(() => service?.dispose());

const secret = () => randomBytes(32).toString("base64url");
const plain = (code: string) => code.replaceAll("-", "");

async function call(
  method: string,
  path: string,
  options: { body?: unknown; credential?: string; origin?: string } = {},
) {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers["content-type"] = "application/json";
  if (options.credential)
    headers.authorization = `Bearer ${options.credential}`;
  if (options.origin) headers.origin = options.origin;
  const response = await fetch(new URL(path, service.url), {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const text = await response.text();
  return {
    status: response.status,
    headers: response.headers,
    text,
    body: text ? (JSON.parse(text) as Record<string, unknown>) : {},
  };
}

async function activated() {
  const [code = ""] = service.issueCodes(1);
  const installation = secret();
  const answer = await call("POST", "/v1/activations", {
    body: { code: plain(code), installation },
  });
  expect(answer.status).toBe(201);
  return installation;
}

async function enabled(
  installation: string,
  portableBookId: string = randomUUID(),
) {
  const request = {
    bookId: randomUUID(),
    portableBookId,
    recoveryKey: secret(),
    grant: secret(),
  };
  const answer = await call("POST", "/v1/books", {
    credential: installation,
    body: request,
  });
  expect(answer.status).toBe(201);
  return request;
}

describe("issuing and redeeming activation codes", () => {
  test("the command stores only hashes, never a code", () => {
    const codes = service.issueCodes(3);
    expect(codes).toHaveLength(3);
    const rows = service.sql("SELECT * FROM activation_codes") as Record<
      string,
      unknown
    >[];
    const stored = JSON.stringify(rows);
    for (const code of codes) {
      expect(stored).not.toContain(code);
      expect(stored).not.toContain(plain(code));
    }
    expect(
      rows.every((row) => /^[0-9a-f]{64}$/.test(String(row.code_hash))),
    ).toBe(true);
  });

  test("competing redemptions of one code have exactly one winner", async () => {
    const [code = ""] = service.issueCodes(1);
    const answers = await Promise.all(
      Array.from({ length: 20 }, () =>
        call("POST", "/v1/activations", {
          body: { code: plain(code), installation: secret() },
        }),
      ),
    );
    const statuses = answers.map((answer) => answer.status).sort();
    expect(statuses.filter((status) => status === 201)).toHaveLength(1);
    expect(statuses.filter((status) => status === 409)).toHaveLength(19);
    expect(answers.find((a) => a.status === 409)?.body).toEqual({
      error: "code-spent",
    });
    const installations = service.sql(
      "SELECT COUNT(*) AS n FROM installations WHERE activated_at IS NOT NULL",
    ) as { n: number }[];
    expect(installations[0]?.n).toBeGreaterThanOrEqual(1);
  });

  test("repeating a redemption after a lost answer succeeds without another code", async () => {
    const [code = ""] = service.issueCodes(1);
    const installation = secret();
    const first = await call("POST", "/v1/activations", {
      body: { code: plain(code), installation },
    });
    const again = await call("POST", "/v1/activations", {
      body: { code: plain(code), installation },
    });
    expect(first.status).toBe(201);
    expect(again.status).toBe(200);
    expect(again.body).toEqual(first.body);
    const status = await call("GET", "/v1/installation", {
      credential: installation,
    });
    expect(status.status).toBe(200);
  });

  test("invalid and malformed codes are explained without echoing them", async () => {
    const unknown = "ABCDEFGHJKMNPQRSTVWX";
    const invalid = await call("POST", "/v1/activations", {
      body: { code: unknown, installation: secret() },
    });
    expect(invalid).toMatchObject({
      status: 404,
      body: { error: "invalid-code" },
    });
    expect(invalid.text).not.toContain(unknown);
    const malformed = await call("POST", "/v1/activations", {
      body: { code: "short", installation: secret() },
    });
    expect(malformed).toMatchObject({
      status: 400,
      body: { error: "invalid-request" },
    });
  });
});

describe("books and recovery keys", () => {
  test("only an activated installation enables a book, and a repeat finds the same one", async () => {
    const refused = await call("POST", "/v1/books", {
      credential: secret(),
      body: {
        bookId: randomUUID(),
        portableBookId: "book",
        recoveryKey: secret(),
        grant: secret(),
      },
    });
    expect(refused).toMatchObject({
      status: 401,
      body: { error: "not-activated" },
    });
    const installation = await activated();
    const request = await enabled(installation);
    const repeat = await call("POST", "/v1/books", {
      credential: installation,
      body: request,
    });
    expect(repeat).toMatchObject({
      status: 200,
      body: { bookId: request.bookId },
    });
    const taken = await call("POST", "/v1/books", {
      credential: installation,
      body: { ...request, grant: secret() },
    });
    expect(taken).toMatchObject({
      status: 409,
      body: { error: "book-exists" },
    });
  });

  test("a key restores only its own book and that book's rounds", async () => {
    const MINE = randomUUID();
    const installation = await activated();
    const mine = await enabled(installation, "portable-mine");
    const other = await enabled(installation, "portable-other");
    service.sql(
      `INSERT INTO rounds (id, book_id, name, name_key, state, created_at) VALUES
       ('${MINE}', '${mine.bookId}', 'First readers', 'first readers', 'open', '2026-12-27T10:00:00.000Z'),
       ('${randomUUID()}', '${other.bookId}', 'Not mine', 'not mine', 'open', '2026-12-27T11:00:00.000Z')`,
    );
    const grant = secret();
    const restore = (body: Record<string, string>, bookId = mine.bookId) =>
      call("POST", `/v1/books/${bookId}/grants`, { body });
    const wrongKey = await restore({
      portableBookId: "portable-mine",
      recoveryKey: secret(),
      grant,
    });
    const unknownBook = await restore(
      { portableBookId: "portable-mine", recoveryKey: mine.recoveryKey, grant },
      randomUUID(),
    );
    expect(wrongKey.body).toEqual({ error: "key-not-recognized" });
    expect(unknownBook.body).toEqual(wrongKey.body);
    const wrongBook = await restore({
      portableBookId: "portable-other",
      recoveryKey: mine.recoveryKey,
      grant,
    });
    expect(wrongBook).toMatchObject({
      status: 409,
      body: { error: "wrong-book" },
    });
    const restored = await restore({
      portableBookId: "portable-mine",
      recoveryKey: mine.recoveryKey,
      grant,
    });
    expect(restored.status).toBe(201);
    expect(restored.body.rounds).toEqual([
      {
        id: MINE,
        name: "First readers",
        state: "open",
        createdAt: "2026-12-27T10:00:00.000Z",
        publishedAt: null,
        closedAt: null,
        closesAt: null,
        reopenedAt: null,
        chapters: 0,
        words: 0,
        pictures: 0,
        readers: 0,
      },
    ]);
    const repeat = await restore({
      portableBookId: "portable-mine",
      recoveryKey: mine.recoveryKey,
      grant,
    });
    expect(repeat.status).toBe(200);
    const elsewhere = await call("GET", `/v1/books/${other.bookId}`, {
      credential: grant,
    });
    expect(elsewhere).toMatchObject({
      status: 401,
      body: { error: "no-access" },
    });
  });

  test("replacing a key retires the old one and keeps existing grants", async () => {
    const installation = await activated();
    const book = await enabled(installation, "portable-replaced");
    const replacement = secret();
    const replaced = await call(
      "PUT",
      `/v1/books/${book.bookId}/recovery-key`,
      {
        credential: book.grant,
        body: { recoveryKey: replacement },
      },
    );
    expect(replaced.status).toBe(200);
    const restore = (recoveryKey: string) =>
      call("POST", `/v1/books/${book.bookId}/grants`, {
        body: {
          portableBookId: "portable-replaced",
          recoveryKey,
          grant: secret(),
        },
      });
    expect((await restore(book.recoveryKey)).body).toEqual({
      error: "key-not-recognized",
    });
    expect((await restore(replacement)).status).toBe(201);
    expect(
      (
        await call("GET", `/v1/books/${book.bookId}`, {
          credential: book.grant,
        })
      ).status,
    ).toBe(200);
  });

  test("the database holds no credential in readable form", async () => {
    const installation = await activated();
    const book = await enabled(installation, "portable-hashed");
    const everything = JSON.stringify([
      service.sql("SELECT * FROM installations"),
      service.sql("SELECT * FROM books"),
      service.sql("SELECT * FROM book_grants"),
    ]);
    for (const value of [installation, book.recoveryKey, book.grant])
      expect(everything).not.toContain(value);
  });
});

describe("transport", () => {
  test("every answer is private, and only the app's origin may call from a browser", async () => {
    const allowed = await call("GET", "/v1/installation", {
      credential: secret(),
      origin: APP_ORIGIN,
    });
    expect(allowed.headers.get("cache-control")).toBe("private, no-store");
    expect(allowed.headers.get("access-control-allow-origin")).toBe(APP_ORIGIN);
    const foreign = await call("GET", "/v1/installation", {
      origin: "https://elsewhere.example",
    });
    expect(foreign).toMatchObject({
      status: 403,
      body: { error: "origin-not-allowed" },
    });
    expect(foreign.headers.get("access-control-allow-origin")).toBeNull();
    const preflight = await fetch(new URL("/v1/books", service.url), {
      method: "OPTIONS",
      headers: { origin: APP_ORIGIN, "access-control-request-method": "POST" },
    });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-headers")).toContain(
      "authorization",
    );
  });

  test("oversized and unknown requests are refused before any work", async () => {
    const large = await call("POST", "/v1/activations", {
      body: { code: "x".repeat(10_000), installation: secret() },
    });
    expect(large).toMatchObject({ status: 413, body: { error: "too-large" } });
    const unknown = await call("GET", "/v1/everything");
    expect(unknown).toMatchObject({
      status: 404,
      body: { error: "not-found" },
    });
  });
});
