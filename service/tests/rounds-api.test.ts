import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { BookBinding } from "../../src/features/beta-reading";
import {
  chapter,
  pictureFile,
  preparedRound,
  publishRequest,
} from "./round-fixtures";
import { startService, type ServiceUnderTest } from "./service-harness";
import { sharedBook, sharingBook, sharingBrowser } from "./sharing-browser";

let service: ServiceUnderTest;
beforeAll(async () => {
  service = await startService();
});
afterAll(() => service?.dispose());

const roundUrl = (binding: BookBinding, roundId: string, rest = "") =>
  new URL(`v1/books/${binding.bookId}/rounds/${roundId}${rest}`, service.url);

/** A raw request, as something other than the app might send. */
function raw(
  url: URL,
  options: {
    method?: string;
    grant?: string;
    body?: BodyInit;
    type?: string;
  } = {},
) {
  const headers: Record<string, string> = {};
  if (options.grant) headers.authorization = `Bearer ${options.grant}`;
  if (options.type) headers["content-type"] = options.type;
  return fetch(url, {
    method: options.method ?? "GET",
    headers,
    body: options.body,
  });
}

const rows = (sql: string) => service.sql(sql) as Record<string, unknown>[];

describe("publishing a round", () => {
  test("the confirmed copy opens only when complete and reads back exactly", async () => {
    const { author, book } = await sharedBook(service);
    const request = await publishRequest("Spring readers");
    const progress: [number, number][] = [];
    const published = await author.rounds.publish(
      book,
      request,
      (sent, total) => progress.push([sent, total]),
    );
    expect(published).toMatchObject({
      ok: true,
      value: {
        id: request.roundId,
        name: "Spring readers",
        state: "open",
        chapters: 3,
        pictures: 2,
        closedAt: null,
        closesAt: null,
        reopenedAt: null,
      },
    });
    // 3 chapters and 2 pictures, each sent once.
    expect(progress.at(-1)).toEqual([5, 5]);
    const view = await author.access.view(book);
    expect(view).toMatchObject({
      kind: "ready",
      book: { kind: "shared", book: { rounds: [{ id: request.roundId }] } },
    });
    const copy = await author.rounds.copy(book, request.roundId);
    if (!copy.ok) throw new Error(copy.error);
    expect(copy.value.round.chapters).toEqual(preparedRound().chapters);
    expect(copy.value.record.manifest.settings).toEqual({
      feedback: "private",
      pdf: "disabled",
    });
    const [picture] = copy.value.record.manifest.pictures;
    const bytes = await author.rounds.picture(
      book,
      request.roundId,
      picture?.sha256 ?? "",
    );
    expect(bytes).toEqual({ ok: true, value: pictureFile(7).bytes });
  });

  test("an interrupted upload stays invisible and a retry finishes the same round", async () => {
    const { author, book, binding } = await sharedBook(service);
    const request = await publishRequest("Interrupted");
    // The round is created and two parts arrive, then the connection drops.
    author.network.failAfter = 3;
    expect(await author.rounds.publish(book, request)).toEqual({
      ok: false,
      error: "unavailable",
    });
    const [stored] = rows(
      `SELECT state FROM rounds WHERE id = '${request.roundId}'`,
    );
    expect(stored).toEqual({ state: "uploading" });
    expect(
      rows(
        `SELECT published_at FROM versions WHERE round_id = '${request.roundId}'`,
      ),
    ).toEqual([{ published_at: null }]);
    author.network.failAfter = Number.POSITIVE_INFINITY;
    author.network.sent.length = 0;
    const retried = await author.rounds.publish(book, request);
    expect(retried).toMatchObject({ ok: true, value: { state: "open" } });
    // Only the three parts still missing were sent again.
    expect(
      author.network.sent.filter((line) => line.includes("/parts/")),
    ).toHaveLength(3);
    expect(
      rows(`SELECT id FROM rounds WHERE book_id = '${binding.bookId}'`),
    ).toHaveLength(1);
  });

  test("a lost answer to publication is finished by repeating it, not duplicated", async () => {
    const { author, book, binding } = await sharedBook(service);
    const request = await publishRequest("Lost answer");
    author.network.lose = "/publication";
    expect(await author.rounds.publish(book, request)).toMatchObject({
      ok: false,
    });
    expect(await author.rounds.publish(book, request)).toMatchObject({
      ok: true,
      value: { id: request.roundId, state: "open" },
    });
    expect(
      rows(`SELECT id FROM rounds WHERE book_id = '${binding.bookId}'`),
    ).toHaveLength(1);
  });

  test("a round ID is never reused for different content or a different name", async () => {
    const { author, book } = await sharedBook(service);
    const request = await publishRequest("First");
    expect(await author.rounds.publish(book, request)).toMatchObject({
      ok: true,
    });
    const changed = await publishRequest(
      "First",
      preparedRound([chapter("c1", "Harbour", "Different words.", 0)]),
    );
    expect(
      await author.rounds.publish(book, {
        ...changed,
        roundId: request.roundId,
      }),
    ).toEqual({ ok: false, error: "round-exists" });
    expect(
      await author.rounds.publish(book, { ...request, name: "Renamed" }),
    ).toEqual({ ok: false, error: "round-exists" });
    const copy = await author.rounds.copy(book, request.roundId);
    expect(copy.ok && copy.value.round.chapters).toEqual(
      preparedRound().chapters,
    );
  });

  test("published rounds of one book need distinct names", async () => {
    const { author, book } = await sharedBook(service);
    expect(
      await author.rounds.publish(book, await publishRequest("Autumn")),
    ).toMatchObject({ ok: true });
    expect(
      await author.rounds.publish(book, await publishRequest("  autumn ")),
    ).toEqual({ ok: false, error: "round-name-taken" });
    // Another book may use the same name.
    const other = await sharedBook(service);
    expect(
      await other.author.rounds.publish(
        other.book,
        await publishRequest("Autumn"),
      ),
    ).toMatchObject({ ok: true });
  });

  test("parts must be named by the manifest, match their hash and fit their size", async () => {
    const { author, book, binding } = await sharedBook(service);
    const request = await publishRequest("Strict parts");
    author.network.failAfter = 1;
    await author.rounds.publish(book, request);
    const [first] = request.plan.manifest.chapters;
    const sha = first?.sha256 ?? "";
    const body = request.plan.parts.get(sha)?.body ?? new Uint8Array();
    const put = (rest: string, data: BodyInit, type = "application/json") =>
      raw(roundUrl(binding, request.roundId, rest), {
        method: "PUT",
        grant: binding.grant,
        body: data,
        type,
      });
    const wrongBytes = new Uint8Array(body);
    wrongBytes[2] = 0x20;
    expect((await put(`/parts/${sha}`, wrongBytes)).status).toBe(400);
    expect(
      (await put(`/parts/${sha}`, new Uint8Array(body), "image/png")).status,
    ).toBe(400);
    expect(
      (await put(`/parts/${"a".repeat(64)}`, new Uint8Array(body))).status,
    ).toBe(400);
    expect(
      (await put(`/parts/${sha}`, new Uint8Array(body.byteLength + 10))).status,
    ).toBe(413);
    const early = await raw(
      roundUrl(binding, request.roundId, "/publication"),
      {
        method: "POST",
        grant: binding.grant,
      },
    );
    expect(early.status).toBe(409);
    expect(await early.json()).toEqual({ error: "parts-missing" });
    expect(
      rows(`SELECT state FROM rounds WHERE id = '${request.roundId}'`),
    ).toEqual([{ state: "uploading" }]);
  });
});

describe("who can read a round", () => {
  test("only a grant for the round's own book reads it, and nothing is cacheable", async () => {
    const owner = await sharedBook(service);
    const request = await publishRequest("Private");
    await owner.author.rounds.publish(owner.book, request);
    const [picture] = request.plan.manifest.pictures;
    const partUrl = roundUrl(
      owner.binding,
      request.roundId,
      `/parts/${picture?.sha256}`,
    );
    const allowed = await raw(partUrl, { grant: owner.binding.grant });
    expect(allowed.status).toBe(200);
    expect(allowed.headers.get("cache-control")).toBe("private, no-store");
    expect(allowed.headers.get("content-security-policy")).toContain("sandbox");
    expect(allowed.headers.get("x-content-type-options")).toBe("nosniff");
    expect(allowed.headers.get("content-disposition")).toBe("attachment");
    expect((await raw(partUrl)).status).toBe(401);
    // Another author's grant, for another book, cannot read this round at all.
    const stranger = await sharedBook(service);
    expect((await raw(partUrl, { grant: stranger.binding.grant })).status).toBe(
      401,
    );
    const viaOtherBook = new URL(
      `v1/books/${stranger.binding.bookId}/rounds/${request.roundId}/parts/${picture?.sha256}`,
      service.url,
    );
    const refused = await raw(viaOtherBook, { grant: stranger.binding.grant });
    expect(refused.status).toBe(404);
    expect(refused.headers.get("cache-control")).toBe("private, no-store");
    expect(await refused.text()).not.toContain("Boats");
  });

  test("a part of one round cannot be read through another round", async () => {
    const { author, book, binding } = await sharedBook(service);
    const first = await publishRequest("First round");
    const second = await publishRequest(
      "Second round",
      preparedRound([chapter("c9", "Elsewhere", "Only in the second.", 0)]),
    );
    await author.rounds.publish(book, first);
    await author.rounds.publish(book, second);
    const [only] = second.plan.manifest.chapters;
    const crossed = await raw(
      roundUrl(binding, first.roundId, `/parts/${only?.sha256}`),
      { grant: binding.grant },
    );
    expect(crossed.status).toBe(404);
    const own = await raw(
      roundUrl(binding, second.roundId, `/parts/${only?.sha256}`),
      {
        grant: binding.grant,
      },
    );
    expect(await own.text()).toContain("Only in the second.");
  });

  test("a recovered browser reads the first version exactly as published", async () => {
    const { author, book, key } = await sharedBook(service);
    const request = await publishRequest("Recovered");
    await author.rounds.publish(book, request);
    const other = sharingBrowser(service);
    const elsewhere = sharingBook(book.portableBookId);
    expect(await other.access.recover(elsewhere, key.text)).toEqual({
      ok: true,
    });
    const copy = await other.rounds.copy(elsewhere, request.roundId);
    expect(copy.ok && copy.value.round.chapters).toEqual(
      preparedRound().chapters,
    );
  });

  test("a damaged or mismatched part is refused rather than shown", async () => {
    const { author, book } = await sharedBook(service);
    const request = await publishRequest("Tampered");
    await author.rounds.publish(book, request);
    const [first] = request.plan.manifest.chapters;
    service.sql(
      `UPDATE round_parts SET body = '{"id":"c1","title":"Forged","blocks":[]}' WHERE round_id = '${request.roundId}' AND sha256 = '${first?.sha256}'`,
    );
    expect(await author.rounds.copy(book, request.roundId)).toEqual({
      ok: false,
      error: "unavailable",
    });
  });
});
