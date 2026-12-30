import { expect, test } from "vitest";
import {
  createWritingBook,
  WritingSession,
  openWritingBook,
  reportingDate,
  type WritingRepository,
  type SavedWritingBook,
} from "../../src/features/book";

function fixture() {
  let sequence = 0;
  const ports = {
    id: () => `id-${++sequence}`,
    now: () => "2026-12-04T05:59:59.000Z",
  };
  let saved: SavedWritingBook = {
    revision: 0,
    book: createWritingBook("America/Chicago", ports),
  };
  const repository: WritingRepository = {
    load: async () => structuredClone(saved),
    create: async (book) => (saved = { revision: 0, book }),
    save: async (revision, book) => {
      if (revision !== saved.revision) throw new Error("Revision conflict");
      saved = structuredClone({ revision: revision + 1, book });
      return saved;
    },
  };
  return { ports, repository, saved };
}

test("creates stable identities and commits text and dated activity together", async () => {
  const { ports, repository, saved } = fixture();
  expect(saved.book.chapter?.id).not.toBe(saved.book.id);
  expect(saved.book).toMatchObject({
    schemaVersion: 12,
    countVersion: 1,
    reportingTimeZone: "America/Chicago",
    chapter: { document: { version: 1 } },
  });
  const session = new WritingSession(saved, repository, ports);
  expect(session.state.status).toBe("saved");
  session.edit("A first chapter");
  expect(session.state.status).toBe("unsaved");
  const flushing = session.flush();
  expect(session.state.status).toBe("saving");
  await flushing;
  expect(session.state.status).toBe("saved");
  expect(await repository.load()).toMatchObject({
    revision: 1,
    book: {
      activity: [
        {
          chapterId: saved.book.chapter?.id ?? "missing",
          date: "2026-12-03",
          before: 0,
          after: 3,
          countVersion: 1,
        },
      ],
    },
  });
  expect(session.state.book.chapter?.document.blocks).toMatchObject([
    { runs: [{ text: "A first chapter" }] },
  ]);
});

test("preserves unsupported stored data for recovery and rejects inconsistent activity", () => {
  const { saved } = fixture();
  expect(openWritingBook(saved)).toMatchObject({ kind: "editable" });
  const future = {
    ...saved,
    book: {
      ...saved.book,
      chapter: {
        ...saved.book.chapter,
        id: saved.book.chapter?.id ?? "missing",
        title: saved.book.chapter?.title ?? "missing",
        document: {
          version: 99,
          blocks: [{ kind: "future", text: "Keep me" }],
        },
      },
    },
  };
  expect(openWritingBook(future)).toEqual({ kind: "recovery", raw: future });
  expect(openWritingBook(null)).toEqual({ kind: "empty" });
  expect(
    openWritingBook({
      ...saved,
      book: { ...saved.book, reportingTimeZone: "invalid" },
    }),
  ).toMatchObject({ kind: "recovery" });
  expect(
    openWritingBook({
      ...saved,
      book: {
        ...saved.book,
        activity: [
          {
            id: "op",
            chapterId: "other",
            before: 0,
            after: 5,
            occurredAt: "2026-12-04T05:59:59.000Z",
            date: "2026-12-04",
            countVersion: 1,
          },
        ],
      },
    }),
  ).toMatchObject({ kind: "recovery" });
});

test("serializes edits across midnight, retaining the latest buffer and original dates after failure", async () => {
  const { ports, repository, saved } = fixture();
  let instant = "2026-12-04T05:59:59.000Z";
  let release = () => {};
  const blocked = new Promise<void>((resolve) => {
    release = resolve;
  });
  let fail = true;
  const boundary: WritingRepository = {
    ...repository,
    save: async (revision, book) => {
      await blocked;
      if (fail) throw new DOMException("Disk full", "QuotaExceededError");
      return repository.save(revision, book);
    },
  };
  const session = new WritingSession(saved, boundary, {
    ...ports,
    now: () => instant,
  });
  const statuses: string[] = [];
  const unsubscribe = session.subscribe(() =>
    statuses.push(session.state.status),
  );
  session.edit("one");
  const first = session.flush();
  expect(session.flush()).toBe(first);
  instant = "2026-12-04T06:00:01.000Z";
  session.edit("one two");
  release();
  await first;
  expect(session.state).toMatchObject({
    status: "failed",
    error: expect.stringContaining("Free up space"),
  });
  session.edit("one two three");
  expect(session.state.status).toBe("failed");
  expect(JSON.parse(session.recoveryDownload())).toMatchObject({
    committedRevision: 0,
    book: {
      activity: [
        { date: "2026-12-03", before: 0, after: 1 },
        { date: "2026-12-04", before: 1, after: 2 },
        { date: "2026-12-04", before: 2, after: 3 },
      ],
    },
  });
  expect(await repository.load()).toEqual(saved);
  fail = false;
  await session.flush();
  expect(await repository.load()).toMatchObject({
    revision: 3,
    book: { activity: [{ after: 1 }, { after: 2 }, { after: 3 }] },
  });
  expect(session.state.status).toBe("saved");
  session.edit("one two three");
  await session.flush();
  expect(statuses).toEqual([
    "unsaved",
    "saving",
    "saving",
    "failed",
    "failed",
    "saving",
    "saved",
  ]);
  unsubscribe();
  // Readers share one frozen snapshot: mutation fails loudly, changing nothing.
  const copy = session.state;
  expect(() => {
    copy.book.title = "mutated";
  }).toThrow(TypeError);
  expect(session.state.book.title).toBe("My book");
});

test("refuses a session that would strip unsupported content or has an invalid timezone", () => {
  const { ports, repository, saved } = fixture();
  expect(
    () =>
      new WritingSession(
        { ...saved, book: { ...saved.book, reportingTimeZone: "invalid" } },
        repository,
        ports,
      ),
  ).toThrow();
  expect(
    () =>
      new WritingSession(
        {
          ...saved,
          book: {
            ...saved.book,
            chapter: {
              ...saved.book.chapter,
              id: saved.book.chapter?.id ?? "missing",
              title: saved.book.chapter?.title ?? "missing",
              document: {
                version: 1,
                // A picture must be described or marked decorative.
                blocks: [
                  {
                    id: "picture",
                    kind: "picture",
                    assetId: "0f1e2d3c-4b5a-4968-8776-a5b4c3d2e1f0",
                    caption: "",
                    alt: " ",
                    decorative: false,
                    width: "medium",
                  },
                ],
              },
            },
          },
        },
        repository,
        ports,
      ),
  ).toThrow();
});

test("activity validates identities, dates, count continuity, and deletion without counting metadata", async () => {
  const { ports, repository, saved } = fixture();
  const session = new WritingSession(saved, repository, ports);
  session.edit("first\nsecond");
  session.edit("");
  await session.flush();
  const current = { revision: 2, book: session.state.book };
  expect(openWritingBook(current).kind).toBe("editable");
  expect(
    current.book.activity.map(({ before, after }) => ({ before, after })),
  ).toEqual([
    { before: 0, after: 2 },
    { before: 2, after: 0 },
  ]);
  expect(new Set(current.book.activity.map(({ id }) => id)).size).toBe(2);
  const first = current.book.activity[0];
  const last = current.book.activity[1];
  if (!first || !last) throw new Error("Missing activity");
  for (const book of [
    { ...current.book, reportingTimeZone: "invalid" },
    { ...current.book, activity: [first, { ...last, id: first.id }] },
    { ...current.book, activity: [first, { ...last, date: "2026-12-04" }] },
    { ...current.book, activity: [first, { ...last, before: 0 }] },
    { ...current.book, activity: [first, { ...last, chapterId: "unknown" }] },
  ])
    expect(openWritingBook({ revision: 2, book }).kind).toBe("recovery");
  expect(reportingDate("2026-03-08T07:59:59.000Z", "America/Chicago")).toBe(
    "2026-03-08",
  );
  expect(reportingDate("2026-12-03T12:00:00.000Z", "Pacific/Auckland")).toBe(
    "2026-12-04",
  );
});

test.each([
  [new DOMException("private details", "UnknownError"), "Choose Retry save"],
  [new DOMException("private details", "BlockedError"), "Close other tabs"],
  [new DOMException("private details", "VersionError"), "before reloading"],
  [
    new DOMException("private details", "UnexpectedError"),
    "download a recovery copy",
  ],
  ["unavailable", "download a recovery copy"],
] as const)(
  "keeps storage details private and offers a next step for %s",
  async (failure, advice) => {
    const { ports, repository, saved } = fixture();
    const session = new WritingSession(
      saved,
      { ...repository, save: () => Promise.reject(failure) },
      ports,
    );
    session.edit("Do not lose this");
    await session.flush();
    expect(session.state).toMatchObject({
      status: "failed",
      error: expect.stringContaining(advice),
    });
    expect(session.state.error).not.toMatch(/private details|Error/);
  },
);

test("malformed persisted activity timestamps remain downloadable recovery data", () => {
  const { saved } = fixture();
  const raw = {
    ...saved,
    book: {
      ...saved.book,
      activity: [
        {
          id: "broken",
          chapterId: saved.book.chapter?.id ?? "missing",
          occurredAt: "garbage",
          date: "2026-12-03",
          before: 0,
          after: 0,
          countVersion: 1,
        },
      ],
    },
  };
  expect(openWritingBook(raw)).toEqual({ kind: "recovery", raw });
});

test("readers share one frozen state snapshot until the session changes", async () => {
  const { ports, repository, saved } = fixture();
  const session = new WritingSession(saved, repository, ports);
  const first = session.state;
  // Many reads per keystroke must not copy the whole book each time.
  expect(session.state).toBe(first);
  expect(Object.isFrozen(first.book.activity)).toBe(true);
  session.edit("Changed text");
  const edited = session.state;
  expect(edited).not.toBe(first);
  expect(first.status).toBe("saved");
  expect(edited.status).toBe("unsaved");
  await session.flush();
  expect(session.state.status).toBe("saved");
  expect(session.state.book.chapter?.document).toEqual(
    edited.book.chapter?.document,
  );
});

test("cached reporting formatters keep per-zone dates and still reject invalid zones", () => {
  const instant = "2026-12-03T12:00:00.000Z";
  for (let repeat = 0; repeat < 2; repeat++) {
    expect(reportingDate(instant, "Pacific/Auckland")).toBe("2026-12-04");
    expect(reportingDate(instant, "America/Chicago")).toBe("2026-12-03");
    expect(() => reportingDate(instant, "Not/AZone")).toThrow(RangeError);
  }
  const { saved } = fixture();
  const invalid = { ...saved.book, reportingTimeZone: "Not/AZone" };
  for (let repeat = 0; repeat < 2; repeat++) {
    expect(openWritingBook(saved).kind).toBe("editable");
    expect(openWritingBook({ revision: 0, book: invalid }).kind).toBe(
      "recovery",
    );
  }
});
