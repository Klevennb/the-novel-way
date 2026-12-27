import { afterAll, beforeAll, describe, expect, test } from "vitest";
import {
  SharingAccess,
  type SharingBook,
} from "../../src/features/beta-reading";
import { HttpSharingService } from "../../src/platform/browser/sharing-client";
import { MemorySharingStore } from "./memory-sharing-store";
import { startService, type ServiceUnderTest } from "./service-harness";

let service: ServiceUnderTest;
beforeAll(async () => {
  service = await startService();
});
afterAll(() => service?.dispose());

/**
 * A browser: its own storage, and a network that can fail on purpose. `lose`
 * delivers the next matching request but drops its answer, as when a
 * connection breaks after the service committed; `down` sends nothing.
 */
function browser() {
  const network = { lose: "", down: false };
  const fetcher: typeof fetch = async (input, init) => {
    if (network.down) throw new TypeError("Failed to fetch");
    const response = await fetch(input, init);
    const path = new URL(String(input)).pathname;
    if (network.lose && path.endsWith(network.lose)) {
      network.lose = "";
      throw new TypeError("Failed to fetch");
    }
    return response;
  };
  const store = new MemorySharingStore();
  const access = new SharingAccess(
    store,
    new HttpSharingService(service.url, fetcher),
  );
  return { access, store, network };
}

let entries = 0;
const book = (portableBookId: string, title = "The Harbour"): SharingBook => ({
  entryId: `entry-${++entries}`,
  portableBookId,
  title,
});

async function sharedFrom(portableBookId: string) {
  const author = browser();
  const [code = ""] = service.issueCodes(1);
  expect(await author.access.activate(code)).toEqual({ ok: true });
  const entry = book(portableBookId);
  expect(await author.access.enable(entry)).toEqual({ ok: true });
  const key = author.access.keyDownload(entry);
  if (!key) throw new Error("No recovery key was prepared.");
  return { author, entry, key };
}

describe("activation", () => {
  test("a typed code activates this browser once; another browser cannot reuse it", async () => {
    const [code = ""] = service.issueCodes(1);
    const first = browser();
    expect(
      await first.access.activate(code.toLowerCase().replaceAll("-", " ")),
    ).toEqual({
      ok: true,
    });
    const second = browser();
    expect(await second.access.activate(code)).toEqual({
      ok: false,
      problem: "code-spent",
    });
    expect(second.store.current).toBeUndefined();
    expect(await second.access.activate("not a code")).toEqual({
      ok: false,
      problem: "code-malformed",
    });
    expect(await second.access.activate("ABCDE-FGHJK-MNPQR-STVWX")).toEqual({
      ok: false,
      problem: "invalid-code",
    });
  });

  test("an answer lost after redemption is finished on the next view, spending one code", async () => {
    const [code = ""] = service.issueCodes(1);
    const author = browser();
    author.network.lose = "/v1/activations";
    expect(await author.access.activate(code)).toEqual({
      ok: false,
      problem: "unavailable",
    });
    expect(author.store.current?.state).toBe("pending");
    const view = await author.access.view(book("portable-lost"));
    expect(view).toMatchObject({ kind: "ready", activated: true });
    expect(author.store.current?.state).toBe("active");
  });

  test("a redemption that never left keeps the code usable", async () => {
    const [code = ""] = service.issueCodes(1);
    const author = browser();
    author.network.down = true;
    expect(await author.access.activate(code)).toMatchObject({
      problem: "unavailable",
    });
    expect(await author.access.view(book("portable-down"))).toEqual({
      kind: "unavailable",
    });
    author.network.down = false;
    expect(await author.access.view(book("portable-down"))).toMatchObject({
      activated: false,
    });
    expect(author.store.current).toBeUndefined();
    expect(await author.access.activate(code)).toEqual({ ok: true });
  });
});

describe("enabling books and recovering them", () => {
  test("one activation enables several books, each with its own key", async () => {
    const { author, entry, key } = await sharedFrom("portable-first");
    const second = book("portable-second", "Second Book");
    expect(await author.access.enable(second)).toEqual({ ok: true });
    const secondKey = author.access.keyDownload(second);
    expect(secondKey?.fileName).toBe("Second Book recovery key.novelway-key");
    expect(secondKey?.text).not.toBe(key.text);
    expect(await author.access.view(entry)).toMatchObject({
      book: { kind: "shared", keySaved: false, keyReady: true },
    });
    await author.access.keyDownloaded(entry);
    expect(author.access.keyDownload(entry)).toBeUndefined();
    expect(await author.access.view(entry)).toMatchObject({
      book: { kind: "shared", keySaved: true, keyReady: false },
    });
  });

  test("a fresh browser regains only the key's book, and needs its own activation for new books", async () => {
    const { entry, key } = await sharedFrom("portable-recovered");
    const laptop = browser();
    const imported = book("portable-recovered");
    expect(await laptop.access.view(imported)).toMatchObject({
      activated: false,
      book: { kind: "not-shared" },
    });
    expect(await laptop.access.recover(imported, key.text)).toEqual({
      ok: true,
    });
    const view = await laptop.access.view(imported);
    expect(view).toMatchObject({
      activated: false,
      book: { kind: "shared", source: "recovered" },
    });
    const original = await laptop.access.view(entry);
    expect(original).toMatchObject({ book: { kind: "not-shared" } });
    expect(await laptop.access.enable(book("portable-new"))).toEqual({
      ok: false,
      problem: "not-activated",
    });
  });

  test("an independent copy of the same book has no rights until a key is used", async () => {
    const { author, entry, key } = await sharedFrom("portable-copied");
    const copy = book("portable-copied");
    expect(copy.entryId).not.toBe(entry.entryId);
    expect(await author.access.view(copy)).toMatchObject({
      book: { kind: "not-shared" },
    });
    expect(await author.access.recover(copy, key.text)).toEqual({ ok: true });
    const another = book("portable-copied");
    expect(await author.access.enable(another)).toEqual({ ok: true });
    expect(await author.access.recover(another, key.text)).toEqual({
      ok: false,
      problem: "already-shared",
    });
  });

  test("a key for another book or another service grants nothing", async () => {
    const { key } = await sharedFrom("portable-keyed");
    const stranger = browser();
    const otherBook = book("portable-unrelated");
    expect(await stranger.access.recover(otherBook, key.text)).toEqual({
      ok: false,
      problem: "wrong-book",
    });
    const forged = key.text.replace(
      /"portableBookId": "[^"]+"/,
      '"portableBookId": "portable-unrelated"',
    );
    expect(await stranger.access.recover(otherBook, forged)).toEqual({
      ok: false,
      problem: "wrong-book",
    });
    const elsewhere = key.text.replace(
      /"service": "[^"]+"/,
      '"service": "https://other.example/"',
    );
    expect(
      await stranger.access.recover(book("portable-keyed"), elsewhere),
    ).toEqual({
      ok: false,
      problem: "other-service",
    });
    expect(await stranger.access.recover(otherBook, "{}")).toEqual({
      ok: false,
      problem: "not-a-key",
    });
    expect(stranger.store.bindings.size).toBe(0);
  });

  test("lost answers while enabling and recovering are finished by the next view", async () => {
    const author = browser();
    const [code = ""] = service.issueCodes(1);
    await author.access.activate(code);
    const entry = book("portable-interrupted");
    author.network.lose = "/v1/books";
    expect(await author.access.enable(entry)).toMatchObject({
      problem: "unavailable",
    });
    expect(await author.access.view(entry)).toMatchObject({
      book: { kind: "shared", keyReady: true, keySaved: false },
    });
    const key = author.access.keyDownload(entry);
    const laptop = browser();
    const imported = book("portable-interrupted");
    laptop.network.lose = "/grants";
    expect(
      await laptop.access.recover(imported, key?.text ?? ""),
    ).toMatchObject({
      problem: "unavailable",
    });
    expect(await laptop.access.view(imported)).toMatchObject({
      book: { kind: "shared", source: "recovered" },
    });
  });

  test("replacing a key retires earlier key files", async () => {
    const { author, entry, key } = await sharedFrom("portable-rotated");
    expect(await author.access.replaceKey(entry)).toEqual({ ok: true });
    const replacement = author.access.keyDownload(entry);
    expect(replacement?.text).not.toBe(key.text);
    const laptop = browser();
    expect(
      await laptop.access.recover(book("portable-rotated"), key.text),
    ).toEqual({
      ok: false,
      problem: "key-not-recognized",
    });
    expect(
      await laptop.access.recover(
        book("portable-rotated"),
        replacement?.text ?? "",
      ),
    ).toEqual({ ok: true });
  });
});
