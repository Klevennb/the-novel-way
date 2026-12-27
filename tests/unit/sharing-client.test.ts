import { describe, expect, test } from "vitest";
import { HttpSharingService } from "../../src/platform/browser/sharing-client";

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
