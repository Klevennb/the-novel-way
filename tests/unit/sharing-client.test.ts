import { describe, expect, test } from "vitest";
import {
  generalInvitationService,
  HttpSharingService,
  personalReadingService,
} from "../../src/platform/browser/sharing-client";
import { readingKey } from "../../src/features/beta-reading";

const BOOK = "0b6c6a9e-4f8f-4f4c-9b7e-5f2c1d3a4b5c";
const SECRET = "A".repeat(43);

/** A service whose answer is fixed, recording what the app sent. */
function answering(respond: () => Response | Promise<Response>) {
  const sent: { url: string; init: RequestInit }[] = [];
  const fetcher: typeof fetch = async (input, init) => {
    sent.push({ url: String(input), init: init ?? {} });
    return respond();
  };
  return {
    sent,
    service: new HttpSharingService("https://sharing.example/api", fetcher),
  };
}
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status });

describe("talking to the sharing service", () => {
  test("a general invitation cannot select another reader or pass through unexpected private fields", async () => {
    const sent: Request[] = [];
    const readerSecret = "B".repeat(43);
    const general = generalInvitationService(
      "https://sharing.example/",
      SECRET,
      async (input, init) => {
        sent.push(new Request(input, init));
        if (sent.length === 1)
          return reply(200, { state: "open", roundId: BOOK, grant: SECRET });
        if (sent.length === 2)
          return reply(200, { state: "open", roundId: BOOK });
        if (sent.length === 3) return reply(201, { roundId: BOOK });
        return reply(401, { error: "no-access" });
      },
    );
    expect(await general.inspect()).toEqual({
      ok: false,
      error: "unavailable",
    });
    expect(await general.inspect()).toEqual({
      ok: true,
      value: { state: "open", roundId: BOOK },
    });
    expect(await general.join(readerSecret, "Lee")).toEqual({
      ok: true,
      value: { roundId: BOOK },
    });
    await general.reading(readerSecret).open();
    for (const [index, request] of sent.entries()) {
      const reading = index === 3;
      expect(request.url).toBe(
        `https://sharing.example/v1/${reading ? "reading" : "general"}`,
      );
      expect(request.headers.get("authorization")).toBe(
        `Bearer ${reading ? readerSecret : SECRET}`,
      );
      expect(request).toMatchObject({
        credentials: "omit",
        cache: "no-store",
        redirect: "error",
        referrerPolicy: "no-referrer",
      });
      if (index === 2)
        expect(await request.json()).toEqual({
          credential: readerSecret,
          displayName: "Lee",
        });
      else expect(request.body).toBeNull();
    }
  });

  test("a reader's place belongs to that reader, round and version", () => {
    const at = {
      readerId: BOOK,
      roundId: "5a1d2c3b-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
      version: 1,
    };
    const key = readingKey(at);
    expect(readingKey({ ...at })).toBe(key);
    for (const changed of [
      { readerId: at.roundId },
      { roundId: BOOK },
      { version: 2 },
    ])
      expect(readingKey({ ...at, ...changed })).not.toBe(key);
  });

  test("reader requests disclose no credential to URLs, redirects, cookies or caches", async () => {
    const sent: Request[] = [];
    const reading = personalReadingService(
      "https://sharing.example/",
      SECRET,
      async (input, init) => {
        sent.push(new Request(input, init));
        return reply(401, { error: "no-access" });
      },
    );
    expect(await reading.open()).toEqual({ ok: false, error: "no-access" });
    expect(await reading.part("ab".repeat(32))).toEqual({
      ok: false,
      error: "no-access",
    });
    expect(sent).toHaveLength(2);
    for (const request of sent) {
      expect(request.url).not.toContain(SECRET);
      expect(request.headers.get("authorization")).toBe(`Bearer ${SECRET}`);
      expect(request).toMatchObject({
        method: "GET",
        redirect: "error",
        credentials: "omit",
        referrerPolicy: "no-referrer",
        cache: "no-store",
      });
    }
  });
  test("credentials travel only in the authorization header, without cookies or caching", async () => {
    const { sent, service } = answering(() =>
      reply(200, {
        bookId: BOOK,
        enabledAt: "2026-12-27T10:00:00.000Z",
        rounds: [],
      }),
    );
    expect(service.url).toBe("https://sharing.example/api/");
    expect(await service.book(SECRET, BOOK)).toMatchObject({ ok: true });
    const [request] = sent;
    expect(request?.url).toBe(`https://sharing.example/api/v1/books/${BOOK}`);
    expect(request?.init).toMatchObject({
      method: "GET",
      credentials: "omit",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      headers: { authorization: `Bearer ${SECRET}` },
    });
    expect(request?.url).not.toContain(SECRET);
  });

  test("known refusals are passed on by name", async () => {
    const { service } = answering(() => reply(409, { error: "code-spent" }));
    expect(await service.redeem("X".repeat(20), SECRET)).toEqual({
      ok: false,
      error: "code-spent",
    });
  });

  test("failures and anything unexpected are unavailable, never success", async () => {
    const cases: (() => Response | Promise<Response>)[] = [
      () => Promise.reject(new TypeError("Failed to fetch")),
      () => new Response("<html>error 1027</html>", { status: 429 }),
      () => reply(500, { error: "something new" }),
      () => reply(200, { activatedAt: "yesterday" }),
      () => reply(200, { activatedAt: "2026-12-27T10:00:00.000Z", extra: 1 }),
    ];
    for (const respond of cases) {
      const { service } = answering(respond);
      expect(await service.installation(SECRET)).toEqual({
        ok: false,
        error: "unavailable",
      });
    }
  });

  test("a request that takes too long is abandoned as unavailable", async () => {
    const service = new HttpSharingService(
      "https://sharing.example/",
      (_input, init) =>
        new Promise((_resolve, reject) =>
          init?.signal?.addEventListener("abort", () =>
            reject(new DOMException("Timed out", "TimeoutError")),
          ),
        ),
      20,
    );
    expect(await service.installation(SECRET)).toEqual({
      ok: false,
      error: "unavailable",
    });
  });
});

describe("a book's rounds on the sharing service", () => {
  const ROUND = "5a1d2c3b-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
  const SHA = "ab".repeat(32);
  const at = { grant: SECRET, bookId: BOOK, roundId: ROUND };

  test("a part travels as its own bytes and media type, under the book's grant", async () => {
    const { sent, service } = answering(() => reply(201, { stored: SHA }));
    const body = new Uint8Array([1, 2, 3]);
    expect(
      await service.rounds.putPart(at, {
        sha256: SHA,
        mediaType: "image/png",
        body,
      }),
    ).toEqual({ ok: true, value: { stored: SHA } });
    const [request] = sent;
    expect(request?.url).toBe(
      `https://sharing.example/api/v1/books/${BOOK}/rounds/${ROUND}/parts/${SHA}`,
    );
    expect(request?.init).toMatchObject({
      method: "PUT",
      credentials: "omit",
      cache: "no-store",
      headers: {
        authorization: `Bearer ${SECRET}`,
        "content-type": "image/png",
      },
    });
    expect(request?.init.body).toEqual(body);
  });

  test("a stored part downloads as bytes; a refusal is passed on", async () => {
    const bytes = new Uint8Array([9, 8, 7]);
    const { service } = answering(() => new Response(bytes, { status: 200 }));
    expect(await service.rounds.part(at, SHA)).toEqual({
      ok: true,
      value: bytes,
    });
    const refused = answering(() => reply(404, { error: "no-round" }));
    expect(await refused.service.rounds.part(at, SHA)).toEqual({
      ok: false,
      error: "no-round",
    });
  });

  test("closing, publishing and discarding use their own routes", async () => {
    const round = {
      id: ROUND,
      name: "Spring",
      state: "closed",
      createdAt: "2026-12-27T10:00:00.000Z",
      publishedAt: "2026-12-27T10:01:00.000Z",
      closedAt: "2026-12-27T12:00:00.000Z",
      closesAt: null,
      reopenedAt: null,
      chapters: 1,
      words: 10,
      pictures: 0,
      readers: 0,
    };
    const { sent, service } = answering(() => reply(200, { round }));
    expect(await service.rounds.close(at)).toEqual({
      ok: true,
      value: { round },
    });
    expect(await service.rounds.publish(at)).toEqual({
      ok: true,
      value: { round },
    });
    const discarding = answering(() => reply(200, { discarded: ROUND }));
    await discarding.service.rounds.discard(at);
    expect(
      [...sent, ...discarding.sent].map(
        ({ url, init }) => `${init.method} ${new URL(url).pathname}`,
      ),
    ).toEqual([
      `POST /api/v1/books/${BOOK}/rounds/${ROUND}/closure`,
      `POST /api/v1/books/${BOOK}/rounds/${ROUND}/publication`,
      `DELETE /api/v1/books/${BOOK}/rounds/${ROUND}`,
    ]);
  });
});
