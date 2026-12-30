import { describe, expect, test } from "vitest";
import {
  createWritingBook,
  isNewWritingBook,
  manuscriptProjection,
  openWritingBook,
  validateWritingTransition,
  WritingSession,
  type SavedWritingBook,
  type WritingBook,
} from "../../src/features/book";
import { countWords } from "../../src/features/manuscript";
import {
  createTransfer,
  decodeBackup,
  decodeTransfer,
  encodeBackup,
  encodeTransfer,
} from "../../src/features/recovery";
import { readerBook } from "../../src/features/reader";
import { mindMaps, richSnapshot } from "./transfer-fixtures";

const NOW = "2026-12-10T12:00:00.000Z";
function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined)
    throw new Error("Fixture value missing");
  return value;
}

function harness() {
  let sequence = 0;
  const ports = { id: () => `id-${++sequence}`, now: () => NOW };
  let saved: SavedWritingBook = {
    revision: 0,
    book: createWritingBook("UTC", ports),
  };
  let failNext = false;
  const repository = {
    load: async () => saved,
    create: async () => saved,
    save: async (revision: number, book: WritingBook) => {
      if (failNext) {
        failNext = false;
        throw new DOMException("Disk full", "QuotaExceededError");
      }
      validateWritingTransition(saved.book, book);
      saved = structuredClone({ revision: revision + 1, book });
      return saved;
    },
  };
  const session = new WritingSession(saved, repository, ports);
  return {
    session,
    saved: () => saved,
    failOnce: () => {
      failNext = true;
    },
  };
}

function createMap(session: WritingSession, name: string) {
  const mapId = must(
    session.changeMindMaps({ kind: "create-map", name, topic: `${name} topic` })
      .createdId,
  );
  const rootId = must(
    session.state.book.mindMaps.maps.find((map) => map.id === mapId)?.nodes[0],
  ).id;
  return { mapId, rootId };
}
function addNode(
  session: WritingSession,
  mapId: string,
  parentId: string,
  title: string,
) {
  return must(
    session.changeMindMaps({
      kind: "add-node",
      mapId,
      parentId,
      title,
      body: `${title} SECRET notes`,
    }).createdId,
  );
}

describe("book schema 11", () => {
  test("new books start with no maps, and maps are not new-book content", () => {
    const { session } = harness();
    expect(session.state.book).toMatchObject({
      schemaVersion: 12,
      mindMaps: { maps: [], mapTrash: [] },
    });
    expect(isNewWritingBook(session.state.book)).toBe(true);
    createMap(session, "Plot");
    expect(isNewWritingBook(session.state.book)).toBe(false);
  });

  test("schema 10 books open with no maps without rewriting their bytes", () => {
    const { session } = harness();
    const legacy = {
      revision: 4,
      book: { ...session.state.book, schemaVersion: 10 },
    };
    Reflect.deleteProperty(legacy.book, "mindMaps");
    const bytes = JSON.stringify(legacy);
    expect(openWritingBook(legacy)).toMatchObject({
      kind: "editable",
      saved: { book: { schemaVersion: 12, mindMaps: { maps: [] } } },
    });
    expect(JSON.stringify(legacy)).toBe(bytes);
    // Schema 10 cannot hold maps; schema 11 must; later schemas are unknown.
    for (const book of [
      { ...legacy.book, mindMaps: mindMaps("a", "b") },
      { ...legacy.book, schemaVersion: 11 },
      { ...session.state.book, schemaVersion: 13 },
    ])
      expect(openWritingBook({ ...legacy, book }).kind).toBe("recovery");
  });

  test("invalid trees, unknown links and identities shared with cards need recovery", async () => {
    const { snapshot } = await richSnapshot();
    const active = snapshot.active;
    expect(openWritingBook(active).kind).toBe("editable");
    const cycle = structuredClone(active);
    must(must(cycle.book.mindMaps.maps[0]).nodes[2]).parentId = "node-ferry";
    const unknownChapter = structuredClone(active);
    must(must(unknownChapter.book.mindMaps.maps[0]).nodes[1]).chapterIds.push(
      "never-a-chapter",
    );
    const shared = structuredClone(active);
    must(must(shared.book.mindMaps.maps[0]).nodes[1]).id = "card-hero";
    const extraField = structuredClone(active) as unknown as {
      book: { mindMaps: Record<string, unknown> };
    };
    extraField.book.mindMaps.version = 2;
    for (const raw of [cycle, unknownChapter, shared, extraField])
      expect(openWritingBook(raw)).toEqual({ kind: "recovery", raw });
  });
});

describe("map commands through the writing session", () => {
  test("map changes queue without activity, counts or reader content", async () => {
    const { session, saved } = harness();
    session.edit("Three real words");
    const activity = session.state.book.activity.length;
    const { mapId, rootId } = createMap(session, "Plot");
    const branch = addNode(session, mapId, rootId, "Storm");
    session.changeMindMaps({
      kind: "link-chapter",
      mapId,
      nodeId: branch,
      chapterId: session.activeChapter.id,
    });
    expect(session.state.status).toBe("unsaved");
    expect(session.state.book.activity).toHaveLength(activity);
    expect(countWords(session.activeChapter.document)).toBe(3);
    for (const projection of [
      manuscriptProjection(session.state.book),
      readerBook(session.state.book),
    ])
      expect(JSON.stringify(projection)).not.toMatch(
        /SECRET|Storm|Plot topic|mindMaps/,
      );
    await session.flush();
    expect(
      saved().book.mindMaps.maps[0]?.nodes.map((node) => node.title),
    ).toEqual(["Plot topic", "Storm"]);
    expect(session.state.status).toBe("saved");
  });

  test("no-op and refused commands queue nothing", () => {
    const { session } = harness();
    const { mapId, rootId } = createMap(session, "Plot");
    const queued = JSON.stringify(session.state);
    expect(
      session.changeMindMaps({ kind: "rename-map", mapId, name: "Plot" }),
    ).toEqual({ createdId: undefined });
    expect(() =>
      session.changeMindMaps({ kind: "remove-node", mapId, id: rootId }),
    ).toThrow(/central topic/);
    expect(() =>
      session.changeMindMaps({
        kind: "link-chapter",
        mapId,
        nodeId: rootId,
        chapterId: "unknown",
      }),
    ).toThrow(/in the manuscript/);
    expect(JSON.stringify(session.state)).toBe(queued);
  });

  test("chapter removal and restoration never rewrite node links", async () => {
    const { session, saved } = harness();
    const chapter = session.activeChapter.id;
    session.changeChapters({ kind: "create", title: "Second" });
    const second = must(session.state.book.remainingChapters[0]).id;
    const { mapId, rootId } = createMap(session, "Plot");
    for (const chapterId of [second, chapter])
      session.changeMindMaps({
        kind: "link-chapter",
        mapId,
        nodeId: rootId,
        chapterId,
      });
    session.changeChapters({ kind: "remove", id: second });
    session.changeChapters({ kind: "restore", id: second });
    await session.flush();
    expect(saved().book.mindMaps.maps[0]?.nodes[0]?.chapterIds).toEqual([
      second,
      chapter,
    ]);
  });

  test("a failed save keeps the maps, and retry saves the newest maps", async () => {
    const { session, saved, failOnce } = harness();
    const { mapId, rootId } = createMap(session, "Plot");
    const branch = addNode(session, mapId, rootId, "Storm");
    addNode(session, mapId, branch, "Lightning");
    failOnce();
    await session.flush();
    expect(session.state).toMatchObject({
      status: "failed",
      error: expect.stringContaining("Free up space"),
    });
    session.changeMindMaps({ kind: "remove-node", mapId, id: branch });
    session.changeMindMaps({ kind: "remove-map", mapId });
    const recovery = JSON.parse(session.recoveryDownload());
    expect(
      recovery.book.mindMaps.mapTrash[0].map.nodeTrash[0].nodes.map(
        (node: { title: string }) => node.title,
      ),
    ).toEqual(["Storm", "Lightning"]);
    await session.flush();
    expect(saved().book.mindMaps).toMatchObject({
      maps: [],
      mapTrash: [{ map: { name: "Plot", nodeTrash: [{ index: 0 }] } }],
    });
    session.changeMindMaps({ kind: "restore-map", mapId });
    session.changeMindMaps({ kind: "restore-node", mapId, id: branch });
    await session.flush();
    expect(
      saved().book.mindMaps.maps[0]?.nodes.map((node) => node.title),
    ).toEqual(["Plot topic", "Storm", "Lightning"]);
  });

  test("read-only and conflicted sessions refuse map commands", () => {
    const { session } = harness();
    session.pause("Another tab owns editing.");
    expect(() => createMap(session, "Plot")).toThrow(/Take editing control/);
    expect(session.state.book.mindMaps.maps).toEqual([]);
  });
});

describe("committed snapshot preservation", () => {
  test("direct saves cannot drop maps or branches or change their trash", async () => {
    const { snapshot } = await richSnapshot();
    const current = snapshot.active.book;
    const droppedMap = structuredClone(current);
    droppedMap.mindMaps.mapTrash = [];
    const droppedBranch = structuredClone(current);
    must(droppedBranch.mindMaps.maps[0]).nodeTrash = [];
    const movedNode = structuredClone(current);
    const [plot] = movedNode.mindMaps.maps;
    const ferry = must(must(plot).nodes.pop());
    must(movedNode.mindMaps.mapTrash[0]).map.nodes.push({
      ...ferry,
      parentId: "node-old",
    });
    for (const next of [droppedMap, droppedBranch, movedNode])
      expect(() => validateWritingTransition(current, next)).toThrow(
        /Mind map/,
      );
    expect(() =>
      validateWritingTransition(current, structuredClone(current)),
    ).not.toThrow();
  });
});

describe("backups and transfers", () => {
  test("backups and current-schema transfers round trip every map", async () => {
    const { snapshot } = await richSnapshot();
    const fromBackup = await decodeBackup(await encodeBackup(snapshot));
    const transfer = createTransfer(snapshot, NOW);
    expect(transfer.schemaVersion).toBe(12);
    const fromTransfer = decodeTransfer(encodeTransfer(transfer));
    for (const decoded of [fromBackup, fromTransfer]) {
      expect(decoded.active.book.mindMaps).toEqual(
        snapshot.active.book.mindMaps,
      );
      expect(decoded.recovery[0]?.saved.book.mindMaps).toEqual(
        mindMaps("book-ch1", "book-cut"),
      );
    }
  });

  test("schema 10 transfers import with no maps; invalid maps are refused", async () => {
    const { snapshot } = await richSnapshot();
    const transfer = JSON.parse(JSON.stringify(createTransfer(snapshot, NOW)));
    const older = structuredClone(transfer);
    older.schemaVersion = 10;
    older.active.book.schemaVersion = 10;
    delete older.active.book.mindMaps;
    const imported = decodeTransfer(
      new TextEncoder().encode(JSON.stringify(older)),
    );
    expect(imported.active.book.mindMaps).toEqual({ maps: [], mapTrash: [] });
    expect(imported.active.book.ideaBoard).toEqual(
      snapshot.active.book.ideaBoard,
    );
    const invalid = structuredClone(transfer);
    invalid.recovery[0].saved.book.mindMaps.maps[0].nodes[0].parentId =
      "node-act1";
    expect(() =>
      decodeTransfer(new TextEncoder().encode(JSON.stringify(invalid))),
    ).toThrow(/inconsistent/);
  });
});

test("copy keeps chapter links and independent identities through save failure, retry and reopen", async () => {
  const { session, saved, failOnce } = harness();
  const { mapId, rootId } = createMap(session, "Copy source");
  const id = addNode(session, mapId, rootId, "Arrival");
  const chapterId = must(session.state.book.chapter).id;
  session.changeMindMaps({
    kind: "link-chapter",
    mapId,
    nodeId: id,
    chapterId,
  });
  await session.flush();
  const source = structuredClone(session.state.book.mindMaps);
  const cardId = must(
    session.changeMindMaps({ kind: "copy-node-to-board", mapId, id }).createdId,
  );
  expect(cardId).not.toBe(id);
  expect(session.state.book.mindMaps).toEqual(source);
  expect(session.state.book.ideaBoard.cards).toEqual([
    expect.objectContaining({
      id: cardId,
      title: "Arrival",
      body: "Arrival SECRET notes",
      chapterIds: [chapterId],
      kind: "idea",
    }),
  ]);
  failOnce();
  await session.flush();
  expect(session.state.status).toBe("failed");
  expect(saved().book.ideaBoard.cards).toHaveLength(0);
  await session.flush();
  expect(session.state.status).toBe("saved");
  expect(saved().book.ideaBoard.cards).toHaveLength(1);
  expect(openWritingBook(saved()).kind).toBe("editable");
  session.changeMindMaps({
    kind: "edit-node",
    mapId,
    id,
    title: "Changed",
    body: "New",
  });
  session.changeMindMaps({ kind: "remove-node", mapId, id });
  expect(session.state.book.ideaBoard.cards[0]?.title).toBe("Arrival");
  session.changeIdeaBoard({ kind: "remove-card", id: cardId });
  session.changeMindMaps({ kind: "restore-node", mapId, id });
  expect(
    session.state.book.mindMaps.maps[0]?.nodes.find((node) => node.id === id)
      ?.title,
  ).toBe("Changed");
  session.changeIdeaBoard({ kind: "restore-card", id: cardId });
  expect(session.state.book.ideaBoard.cards[0]?.title).toBe("Arrival");
  const before = session.state.book;
  expect(() =>
    session.changeMindMaps({
      kind: "copy-node-to-board",
      mapId,
      id: "missing",
    }),
  ).toThrow(/Restore/);
  expect(session.state.book).toEqual(before);
});

test("copied cards and source nodes survive backup and transfer round trips", async () => {
  const { snapshot } = await richSnapshot();
  const session = new WritingSession(
    snapshot.active,
    {
      load: async () => snapshot.active,
      create: async () => snapshot.active,
      save: async () => {
        throw new Error("not used");
      },
    },
    { id: () => "copied-card", now: () => NOW },
  );
  const map = must(snapshot.active.book.mindMaps.maps[0]);
  const node = must(map.nodes[1]);
  session.changeMindMaps({
    kind: "copy-node-to-board",
    mapId: map.id,
    id: node.id,
  });
  snapshot.active.book = session.state.book;
  for (const decoded of [
    await decodeBackup(await encodeBackup(snapshot)),
    decodeTransfer(encodeTransfer(createTransfer(snapshot, NOW))),
  ]) {
    expect(decoded.active.book.ideaBoard).toEqual(
      snapshot.active.book.ideaBoard,
    );
    expect(decoded.active.book.mindMaps).toEqual(snapshot.active.book.mindMaps);
  }
});
