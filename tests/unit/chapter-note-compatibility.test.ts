import { expect, test } from "vitest";
import { unzipSync, zipSync, strToU8 } from "fflate";
import {
  createWritingBook,
  openWritingBook,
  manuscriptProjection,
  WritingSession,
  type SavedWritingBook,
} from "../../src/features/book";
import { encodeBackup, decodeBackup } from "../../src/features/recovery";

function fixture() {
  let id = 0;
  const ports = {
    id: () => `compatibility-${++id}`,
    now: () => "2026-12-04T12:00:00.000Z",
  };
  const saved: SavedWritingBook = {
    revision: 0,
    book: createWritingBook("UTC", ports),
  };
  return { saved, ports };
}

test("reader-facing projection whitelists manuscript fields and excludes private note context", () => {
  const { saved, ports } = fixture();
  const session = new WritingSession(
    saved,
    {
      load: async () => saved,
      create: async () => saved,
      save: async () => saved,
    },
    ports,
  );
  const id = session.addNote();
  if (!id) throw new Error("Missing note");
  session.editNote(id, "SECRET title", "SECRET body");
  const projection = manuscriptProjection(session.state.book);
  expect(Object.keys(projection).sort()).toEqual(["chapters", "title"]);
  expect(Object.keys(projection.chapters[0] ?? {}).sort()).toEqual([
    "document",
    "id",
    "title",
  ]);
  expect(JSON.stringify(projection)).not.toMatch(
    /SECRET|notes|anchor|chapterId/,
  );
  projection.chapters[0]?.document.blocks.splice(0);
  expect(session.state.book.chapter?.document.blocks).toHaveLength(1);
});

test("legacy books migrate without rewriting input and malformed notes remain recoverable", () => {
  const { saved } = fixture();
  const legacy = { revision: 7, book: { ...saved.book, schemaVersion: 1 } };
  for (const key of [
    "notes",
    "author",
    "remainingChapters",
    "groups",
    "goal",
    "trash",
    "writingPreferences",
    "ideaBoard",
    "mindMaps",
  ])
    Reflect.deleteProperty(legacy.book, key);
  const bytes = JSON.stringify(legacy);
  expect(openWritingBook(legacy)).toMatchObject({
    kind: "editable",
    saved: { revision: 7, book: { schemaVersion: 11, notes: [] } },
  });
  expect(JSON.stringify(legacy)).toBe(bytes);
  const valid = {
    id: "note",
    chapterId: saved.book.chapter?.id ?? "missing",
    title: "",
    body: "Keep me",
    anchor: { kind: "chapter" },
  };
  for (const notes of [
    [valid, valid],
    [{ ...valid, chapterId: "missing" }],
    [{ ...valid, body: 42 }],
    [{ ...valid, anchor: { kind: "future", excerpt: "Private" } }],
    null,
  ]) {
    const raw = { ...saved, book: { ...saved.book, notes } };
    expect(openWritingBook(raw)).toEqual({ kind: "recovery", raw });
  }
});

test("malformed legacy metadata reaches recovery without losing the original payload", () => {
  const { saved } = fixture();
  for (const invalid of [
    { reportingTimeZone: "invalid" },
    { createdAt: "garbage" },
  ]) {
    const raw = {
      revision: 1,
      book: { ...saved.book, schemaVersion: 1, ...invalid },
    };
    for (const key of [
      "notes",
      "author",
      "remainingChapters",
      "groups",
      "goal",
      "trash",
      "writingPreferences",
      "ideaBoard",
      "mindMaps",
    ])
      Reflect.deleteProperty(raw.book, key);
    expect(openWritingBook(raw)).toEqual({ kind: "recovery", raw });
  }
});

test("backups declare the notes schema and preserve active and retained note identities", async () => {
  const { saved } = fixture();
  saved.book.notes = [
    {
      id: "note",
      chapterId: saved.book.chapter?.id ?? "missing",
      title: "Private",
      body: "Preserve café 星",
      anchor: { kind: "chapter" },
    },
  ];
  const snapshot = {
    active: saved,
    recovery: [
      {
        id: "00000000-0000-4000-8000-000000000001",
        createdAt: "2026-12-04T12:00:00.000Z",
        saved: structuredClone(saved),
      },
    ],
  };
  const bytes = await encodeBackup(snapshot);
  const manifest = unzipSync(bytes)["manifest.json"];
  expect(JSON.parse(new TextDecoder().decode(manifest)).schemaVersion).toBe(11);
  expect(await decodeBackup(bytes)).toEqual(snapshot);
});

test("version-one full backups remain restorable and migrate to empty notes", async () => {
  const { saved } = fixture();
  const files = unzipSync(await encodeBackup({ active: saved, recovery: [] }));
  const legacy = JSON.parse(new TextDecoder().decode(files["book.json"]));
  legacy.book.schemaVersion = 1;
  for (const key of [
    "notes",
    "author",
    "remainingChapters",
    "groups",
    "goal",
    "trash",
    "writingPreferences",
    "ideaBoard",
    "mindMaps",
  ])
    delete legacy.book[key];
  const bytes = strToU8(JSON.stringify(legacy));
  files["book.json"] = bytes;
  const manifest = JSON.parse(new TextDecoder().decode(files["manifest.json"]));
  manifest.schemaVersion = 1;
  manifest.files[0].size = bytes.length;
  manifest.files[0].sha256 = Buffer.from(
    await crypto.subtle.digest("SHA-256", new Uint8Array(bytes)),
  ).toString("hex");
  files["manifest.json"] = strToU8(JSON.stringify(manifest));
  const restored = await decodeBackup(zipSync(files));
  expect(restored.active.book).toEqual(saved.book);
  expect(legacy.book.notes).toBeUndefined();
});
