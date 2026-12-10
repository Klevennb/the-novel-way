import { describe, expect, test } from "vitest";
import {
  applyIdeaBoardCommand,
  BOARD_EXTENT,
  clampPosition,
  emptyIdeaBoard,
  ideaBoardIssues,
  ideaBoardSchema,
  IdeaBoardCommandError,
  nextCardPosition,
  validateIdeaBoardTransition,
  type IdeaBoard,
  type IdeaBoardCommand,
} from "../../src/features/brainstorming/content";

const NOW = "2026-12-10T12:00:00.000Z";
function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined)
    throw new Error("Fixture value missing");
  return value;
}
const chapters = new Set(["ch-1", "ch-2"]);
const trashedChapter = "ch-trashed";

function context(prefix = "id", start = 0) {
  let sequence = start;
  return {
    id: () => `${prefix}-${++sequence}`,
    now: () => NOW,
    liveChapterIds: chapters,
    knownChapterIds: new Set([...chapters, trashedChapter]),
  };
}

/** Run commands in order, as the session would, returning each board. */
function run(board: IdeaBoard, ...commands: IdeaBoardCommand[]) {
  const ports = context(
    "id",
    board.cards.length +
      board.cardTrash.length +
      board.connections.length +
      board.connectionTrash.length,
  );
  return commands.reduce(
    (current, command) => applyIdeaBoardCommand(current, command, ports).board,
    board,
  );
}

const card = (title: string): IdeaBoardCommand => ({
  kind: "create-card",
  cardKind: "character",
  title,
  body: "",
});

/** Three cards a→b ("loves"), b→c ("fears"), a→c (""). */
function triangle(): IdeaBoard {
  return run(
    emptyIdeaBoard(),
    card("Ada"),
    card("Ben"),
    card("Cy"),
    {
      kind: "create-connection",
      sourceId: "id-1",
      targetId: "id-2",
      label: "loves",
    },
    {
      kind: "create-connection",
      sourceId: "id-2",
      targetId: "id-3",
      label: "fears",
    },
    {
      kind: "create-connection",
      sourceId: "id-1",
      targetId: "id-3",
      label: "",
    },
  );
}

const refused = (board: IdeaBoard, command: IdeaBoardCommand) => {
  const before = JSON.stringify(board);
  let message = "";
  try {
    applyIdeaBoardCommand(board, command, context("other"));
  } catch (error) {
    expect(error).toBeInstanceOf(IdeaBoardCommandError);
    message = (error as Error).message;
  }
  expect(JSON.stringify(board)).toBe(before);
  return message;
};

describe("idea cards", () => {
  test("create, edit, move and reorder keep stable identities without mutating input", () => {
    const empty = emptyIdeaBoard();
    const created = applyIdeaBoardCommand(
      empty,
      {
        kind: "create-card",
        cardKind: "place",
        title: "  Harbour ",
        body: "Salt\n  air ",
      },
      context(),
    );
    expect(empty.cards).toEqual([]);
    expect(created).toMatchObject({ changed: true, createdId: "id-1" });
    expect(created.board.cards).toEqual([
      {
        id: "id-1",
        kind: "place",
        title: "Harbour",
        body: "Salt\n  air ",
        position: { x: 40, y: 40 },
        chapterIds: [],
      },
    ]);
    const board = run(
      created.board,
      { kind: "create-card", cardKind: "scene", title: "Storm", body: "" },
      {
        kind: "edit-card",
        id: "id-1",
        cardKind: "idea",
        title: "Port",
        body: "<b>plain</b>",
      },
      { kind: "move-card", id: "id-1", position: { x: 500.4, y: -9 } },
      { kind: "reorder-card", id: "id-1", direction: "down" },
    );
    expect(board.cards.map((item) => item.title)).toEqual(["Storm", "Port"]);
    expect(board.cards[1]).toMatchObject({
      id: "id-1",
      kind: "idea",
      body: "<b>plain</b>",
      position: { x: 500, y: 0 },
    });
  });

  test("no-op commands report no change and return the same board", () => {
    const board = triangle();
    for (const command of [
      { kind: "reorder-card", id: "id-1", direction: "up" },
      { kind: "reorder-card", id: "id-3", direction: "down" },
      { kind: "move-card", id: "id-1", position: { x: 40, y: 40 } },
      {
        kind: "edit-card",
        id: "id-2",
        cardKind: "character",
        title: "Ben",
        body: "",
      },
      { kind: "unlink-chapter", cardId: "id-1", chapterId: "ch-1" },
    ] as const) {
      const result = applyIdeaBoardCommand(board, command, context());
      expect(result).toEqual({ board, changed: false, createdId: undefined });
      expect(result.board).toBe(board);
    }
  });

  test("invalid card commands are refused and leave the board unchanged", () => {
    const board = triangle();
    expect(refused(board, card("   "))).toMatch(/card title/);
    expect(
      refused(board, {
        kind: "edit-card",
        id: "missing",
        cardKind: "idea",
        title: "x",
        body: "",
      }),
    ).toMatch(/no longer on the board/);
    expect(
      refused(board, {
        kind: "move-card",
        id: "id-1",
        position: { x: Number.NaN, y: 0 },
      }),
    ).toMatch(/whole-number/);
    expect(
      refused(board, {
        kind: "edit-card",
        id: "id-1",
        cardKind: "monster" as "idea",
        title: "x",
        body: "",
      }),
    ).toMatch(/invalid/);
  });

  test("positions are clamped to the documented board extent", () => {
    expect(clampPosition({ x: 99_999, y: -4 })).toEqual({
      x: BOARD_EXTENT.width,
      y: 0,
    });
    const crowded = run(
      emptyIdeaBoard(),
      ...Array.from({ length: 7 }, (_, n) => card(`C${n}`)),
    );
    expect(crowded.cards[6]?.position).toEqual({ x: 40, y: 190 });
    expect(nextCardPosition(crowded)).toEqual({ x: 260, y: 190 });
  });
});

describe("connections and chapter links", () => {
  test("labeled connections allow cycles and parallel links but not self-links", () => {
    const board = run(
      triangle(),
      {
        kind: "create-connection",
        sourceId: "id-3",
        targetId: "id-1",
        label: " cycles ",
      },
      {
        kind: "create-connection",
        sourceId: "id-1",
        targetId: "id-2",
        label: "envies",
      },
      { kind: "edit-connection", id: "id-4", label: "adores" },
    );
    expect(board.connections.map((item) => item.label)).toEqual([
      "adores",
      "fears",
      "",
      "cycles",
      "envies",
    ]);
    expect(
      refused(board, {
        kind: "create-connection",
        sourceId: "id-1",
        targetId: "id-1",
        label: "",
      }),
    ).toMatch(/two different cards/);
    expect(
      refused(board, {
        kind: "create-connection",
        sourceId: "id-1",
        targetId: "gone",
        label: "",
      }),
    ).toMatch(/no longer on the board/);
    expect(
      refused(board, { kind: "edit-connection", id: "gone", label: "x" }),
    ).toMatch(/connection is no longer/);
  });

  test("chapter links use identities: only live chapters can be newly linked", () => {
    const board = run(
      triangle(),
      { kind: "link-chapter", cardId: "id-1", chapterId: "ch-2" },
      { kind: "link-chapter", cardId: "id-1", chapterId: "ch-1" },
      { kind: "link-chapter", cardId: "id-1", chapterId: "ch-2" },
    );
    expect(board.cards[0]?.chapterIds).toEqual(["ch-2", "ch-1"]);
    expect(
      refused(board, {
        kind: "link-chapter",
        cardId: "id-1",
        chapterId: trashedChapter,
      }),
    ).toMatch(/in the manuscript/);
    const unlinked = run(board, {
      kind: "unlink-chapter",
      cardId: "id-1",
      chapterId: "ch-2",
    });
    expect(unlinked.cards[0]?.chapterIds).toEqual(["ch-1"]);
  });
});

describe("removal and restoration", () => {
  test("removing a card suspends its connections, and restoring returns them in place", () => {
    const board = triangle();
    const removed = run(board, { kind: "remove-card", id: "id-2" });
    expect(removed.cards.map((item) => item.id)).toEqual(["id-1", "id-3"]);
    expect(removed.connections.map((item) => item.id)).toEqual(["id-6"]);
    expect(removed.cardTrash).toEqual([
      { card: board.cards[1], index: 1, removedAt: NOW },
    ]);
    expect(removed.connectionTrash).toEqual([
      {
        connection: board.connections[0],
        index: 0,
        removedAt: NOW,
        reason: "endpoint-removed",
      },
      {
        connection: board.connections[1],
        index: 1,
        removedAt: NOW,
        reason: "endpoint-removed",
      },
    ]);
    expect(run(removed, { kind: "restore-card", id: "id-2" })).toEqual(board);
  });

  test("shared endpoints restore in either order without duplicating connections", () => {
    const board = triangle();
    const both = run(
      board,
      { kind: "remove-card", id: "id-1" },
      { kind: "remove-card", id: "id-2" },
    );
    // a→b was suspended once, by the first removal, and stays a single record.
    expect(both.connectionTrash.map((item) => item.connection.id)).toEqual([
      "id-4",
      "id-6",
      "id-5",
    ]);
    const aFirst = run(both, { kind: "restore-card", id: "id-1" });
    expect(aFirst.connections.map((item) => item.id)).toEqual(["id-6"]);
    expect(aFirst.connectionTrash.map((item) => item.connection.id)).toEqual([
      "id-4",
      "id-5",
    ]);
    // Each card returns to its own removal index, clamped to the list at the
    // time; restoring out of removal order is complete but reorders cards.
    const bothBack = run(aFirst, { kind: "restore-card", id: "id-2" });
    expect(bothBack.cards.map((item) => item.id)).toEqual([
      "id-2",
      "id-1",
      "id-3",
    ]);
    expect(bothBack.cards).toEqual(
      expect.arrayContaining(board.cards.map((item) => item)),
    );
    expect(bothBack.connections.map((item) => item.id).sort()).toEqual([
      "id-4",
      "id-5",
      "id-6",
    ]);
    expect(bothBack.connectionTrash).toEqual([]);
    expect(bothBack.cardTrash).toEqual([]);
    expect(
      run(
        both,
        { kind: "restore-card", id: "id-2" },
        { kind: "restore-card", id: "id-1" },
      ),
    ).toEqual(board);
  });

  test("explicitly removed connections stay removed and need live endpoints to restore", () => {
    const board = run(
      triangle(),
      { kind: "remove-connection", id: "id-4" },
      { kind: "remove-card", id: "id-1" },
    );
    expect(board.connectionTrash[0]).toMatchObject({
      reason: "explicit",
      index: 0,
    });
    expect(refused(board, { kind: "restore-connection", id: "id-4" })).toMatch(
      /Restore the card "Ada"/,
    );
    const restored = run(board, { kind: "restore-card", id: "id-1" });
    expect(restored.connections.map((item) => item.id)).toEqual([
      "id-5",
      "id-6",
    ]);
    const relinked = run(restored, { kind: "restore-connection", id: "id-4" });
    expect(relinked).toEqual(triangle());
  });

  test("restoration clamps to a changed list and keeps newer edits", () => {
    const board = run(
      triangle(),
      { kind: "remove-card", id: "id-3" },
      { kind: "remove-card", id: "id-2" },
      {
        kind: "edit-card",
        id: "id-1",
        cardKind: "scene",
        title: "Ada edited",
        body: "new",
      },
    );
    const restored = run(board, { kind: "restore-card", id: "id-3" });
    expect(restored.cards.map((item) => item.id)).toEqual(["id-1", "id-3"]);
    expect(restored.cards[0]).toMatchObject({
      title: "Ada edited",
      body: "new",
    });
    expect(restored.connections.map((item) => item.id)).toEqual(["id-6"]);
  });

  test("repeated delete and restore cycles keep one trash record per identity", () => {
    let board = triangle();
    for (let cycle = 0; cycle < 3; cycle++)
      board = run(
        board,
        { kind: "remove-card", id: "id-2" },
        { kind: "restore-card", id: "id-2" },
      );
    expect(board).toEqual(triangle());
    expect(refused(board, { kind: "restore-card", id: "id-2" })).toMatch(
      /not in trash/,
    );
    expect(refused(board, { kind: "restore-connection", id: "id-4" })).toMatch(
      /not in trash/,
    );
    expect(refused(board, { kind: "remove-connection", id: "gone" })).toMatch(
      /no longer/,
    );
    expect(refused(board, { kind: "remove-card", id: "gone" })).toMatch(
      /no longer/,
    );
  });

  test("identity collisions are refused rather than overwritten", () => {
    const board = triangle();
    const colliding = { ...context(), id: () => "id-2" };
    expect(() => applyIdeaBoardCommand(board, card("Dup"), colliding)).toThrow(
      /unresolved/,
    );
    const restoredTwice: IdeaBoard = {
      ...board,
      cardTrash: [
        {
          card: structuredClone(must(board.cards[0])),
          index: 0,
          removedAt: NOW,
        },
      ],
    };
    expect(
      refused(restoredTwice, { kind: "restore-card", id: "id-1" }),
    ).toMatch(/already on the board/);
  });
});

describe("graph validation", () => {
  const issues = (board: IdeaBoard) =>
    ideaBoardIssues(board, new Set([...chapters, trashedChapter]));

  test("valid live and trash graphs have no issues", () => {
    const board = run(
      triangle(),
      { kind: "link-chapter", cardId: "id-3", chapterId: "ch-1" },
      { kind: "remove-card", id: "id-1" },
    );
    expect(ideaBoardSchema.parse(board)).toEqual(board);
    expect(issues(board)).toEqual([]);
    expect(
      issues({
        ...board,
        cards: [
          { ...must(board.cards[0]), chapterIds: [trashedChapter] },
          must(board.cards[1]),
        ],
      }),
    ).toEqual([]);
  });

  test("duplicate identities, dangling endpoints and unknown chapters are reported", () => {
    const board = triangle();
    const [a, b] = board.cards;
    const [ab] = board.connections;
    if (!a || !b || !ab) throw new Error("fixture");
    expect(
      issues({ ...board, cardTrash: [{ card: a, index: 0, removedAt: NOW }] }),
    ).toContain("Duplicate idea card identity.");
    expect(
      issues({
        ...board,
        connectionTrash: [
          { connection: ab, index: 0, removedAt: NOW, reason: "explicit" },
        ],
      }),
    ).toContain("Duplicate idea connection identity.");
    expect(issues({ ...board, cards: [a] })).toContain(
      "An active idea connection needs two available cards.",
    );
    expect(
      issues({ ...board, connections: [{ ...ab, targetId: ab.sourceId }] }),
    ).toContain("An idea connection joins a card to itself.");
    expect(
      issues({
        ...board,
        connections: [],
        connectionTrash: [
          {
            connection: { ...ab, targetId: "nowhere" },
            index: 0,
            removedAt: NOW,
            reason: "explicit",
          },
        ],
      }),
    ).toContain("A removed idea connection refers to an unknown card.");
    expect(
      issues({
        ...board,
        connections: [],
        connectionTrash: [
          {
            connection: ab,
            index: 0,
            removedAt: NOW,
            reason: "endpoint-removed",
          },
        ],
      }),
    ).toContain("A suspended idea connection has no removed card.");
    expect(
      issues({
        ...board,
        cards: [
          { ...a, chapterIds: ["ch-1", "ch-1"] },
          ...board.cards.slice(1),
        ],
      }),
    ).toContain("An idea card links a chapter twice.");
    expect(
      issues({
        ...board,
        cards: [{ ...a, chapterIds: ["unknown"] }, ...board.cards.slice(1)],
      }),
    ).toContain("An idea card links an unknown chapter.");
  });

  test("shape validation rejects unknown fields, kinds and coordinates", () => {
    const board = triangle();
    const [a] = board.cards;
    if (!a) throw new Error("fixture");
    for (const bad of [
      { ...board, extra: true },
      { ...board, cards: [{ ...a, kind: "monster" }] },
      { ...board, cards: [{ ...a, position: { x: 1.5, y: 0 } }] },
      {
        ...board,
        cards: [{ ...a, position: { x: BOARD_EXTENT.width + 1, y: 0 } }],
      },
      { ...board, cards: [{ ...a, title: " " }] },
      { ...board, cards: [{ ...a, color: "red" }] },
    ])
      expect(ideaBoardSchema.safeParse(bad).success).toBe(false);
  });
});

describe("committed board transitions", () => {
  const committed = triangle();
  const accepts = (next: IdeaBoard) =>
    expect(() => validateIdeaBoardTransition(committed, next)).not.toThrow();
  const rejects = (next: IdeaBoard, message: RegExp) =>
    expect(() => validateIdeaBoardTransition(committed, next)).toThrow(message);

  test("every command produces an accepted transition", () => {
    const commands: IdeaBoardCommand[] = [
      card("New"),
      {
        kind: "edit-card",
        id: "id-1",
        cardKind: "place",
        title: "A",
        body: "b",
      },
      { kind: "move-card", id: "id-1", position: { x: 9, y: 9 } },
      { kind: "reorder-card", id: "id-1", direction: "down" },
      { kind: "remove-card", id: "id-1" },
      {
        kind: "create-connection",
        sourceId: "id-3",
        targetId: "id-1",
        label: "x",
      },
      { kind: "edit-connection", id: "id-4", label: "x" },
      { kind: "remove-connection", id: "id-4" },
      { kind: "link-chapter", cardId: "id-1", chapterId: "ch-1" },
    ];
    for (const command of commands) accepts(run(committed, command));
    const removed = run(
      committed,
      { kind: "remove-card", id: "id-2" },
      { kind: "remove-connection", id: "id-6" },
    );
    for (const command of [
      { kind: "restore-card", id: "id-2" },
      { kind: "restore-connection", id: "id-6" },
    ] as const)
      expect(() =>
        validateIdeaBoardTransition(removed, run(removed, command)),
      ).not.toThrow();
  });

  test("direct malformed saves cannot drop, rewrite or invent trash", () => {
    rejects(
      {
        ...committed,
        cards: committed.cards.slice(1),
        connections: [must(committed.connections[1])],
      },
      /cards must be preserved/,
    );
    rejects({ ...committed, connections: [] }, /connections must be preserved/);
    const removed = run(committed, { kind: "remove-card", id: "id-1" });
    rejects(
      { ...removed, cardTrash: [{ ...must(removed.cardTrash[0]), index: 2 }] },
      /original content and list position/,
    );
    rejects(
      {
        ...removed,
        cardTrash: [
          {
            ...must(removed.cardTrash[0]),
            card: { ...must(committed.cards[0]), title: "Changed" },
          },
        ],
      },
      /original content/,
    );
    expect(() =>
      validateIdeaBoardTransition(removed, {
        ...removed,
        cardTrash: [
          {
            ...must(removed.cardTrash[0]),
            removedAt: "2027-01-01T00:00:00.000Z",
          },
        ],
      }),
    ).toThrow(/trash cannot change/);
    expect(() =>
      validateIdeaBoardTransition(removed, { ...removed, cardTrash: [] }),
    ).toThrow(/cards must be preserved/);
    const restored = run(removed, { kind: "restore-card", id: "id-1" });
    expect(() =>
      validateIdeaBoardTransition(removed, {
        ...restored,
        cards: restored.cards.map((item) => ({ ...item, title: "Rewritten" })),
      }),
    ).toThrow(/restored unchanged/);
    const invented = run(committed, card("Fresh"));
    rejects(
      {
        ...committed,
        cardTrash: [
          { card: must(invented.cards[3]), index: 3, removedAt: NOW },
        ],
      },
      /cannot enter trash before it is saved/,
    );
  });
});
