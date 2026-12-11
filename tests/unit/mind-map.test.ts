import { describe, expect, test } from "vitest";
import {
  applyMindMapCommand,
  emptyMindMaps,
  MAP_ZOOM,
  mindMapIssues,
  MindMapCommandError,
  validateMindMapsTransition,
  type MindMapCommand,
  type MindMaps,
} from "../../src/features/brainstorming/content";
import { layoutMap } from "../../src/features/brainstorming/mind-map-layout";
import { structuralMove } from "../../src/features/brainstorming/mind-map-moves";
import { mindMaps as richMaps } from "./transfer-fixtures";

function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined)
    throw new Error("Fixture value missing");
  return value;
}
const NOW = "2026-12-10T12:00:00.000Z";
const LIVE = "chapter-live";
const TRASHED = "chapter-trashed";

function context() {
  let sequence = 0;
  return {
    id: () => `id-${++sequence}`,
    now: () => NOW,
    liveChapterIds: new Set([LIVE]),
    knownChapterIds: new Set([LIVE, TRASHED]),
  };
}

/** Run commands in order, checking each committed transition. */
function run(start: MindMaps, ...commands: MindMapCommand[]) {
  const ports = context();
  let maps = start;
  const created: (string | undefined)[] = [];
  for (const command of commands) {
    const result = applyMindMapCommand(maps, command, ports);
    validateMindMapsTransition(maps, result.mindMaps);
    maps = result.mindMaps;
    created.push(result.createdId);
  }
  return { maps, created };
}
const refused = (maps: MindMaps, command: MindMapCommand) => {
  const before = JSON.stringify(maps);
  expect(() => applyMindMapCommand(maps, command, context())).toThrow(
    MindMapCommandError,
  );
  expect(JSON.stringify(maps)).toBe(before);
};
const plot = () => richMaps(LIVE, TRASHED);
/** The tree in pre-order with every branch expanded: indentation is depth. */
const outline = (maps: MindMaps, mapId = "map-plot") => {
  const map = maps.maps.find((item) => item.id === mapId);
  if (!map) return [];
  return layoutMap({
    ...map,
    nodes: map.nodes.map((node) => ({ ...node, collapsed: false })),
  }).nodes.map((item) => `${"  ".repeat(item.depth)}${item.node.title}`);
};

describe("creating and naming maps", () => {
  test("each map has a central topic with an independent identity", () => {
    const { maps, created } = run(
      emptyMindMaps(),
      { kind: "create-map", name: " Characters ", topic: "" },
      { kind: "create-map", name: "Places", topic: "The island" },
    );
    expect(created).toEqual(["id-1", "id-3"]);
    expect(maps.maps).toEqual([
      {
        id: "id-1",
        name: "Characters",
        nodes: [
          {
            id: "id-2",
            parentId: null,
            title: "Characters",
            body: "",
            collapsed: false,
            chapterIds: [],
          },
        ],
        viewport: { x: 0, y: 0, zoom: 100 },
        nodeTrash: [],
      },
      expect.objectContaining({
        id: "id-3",
        name: "Places",
        nodes: [expect.objectContaining({ id: "id-4", title: "The island" })],
      }),
    ]);
    const renamed = run(maps, {
      kind: "rename-map",
      mapId: "id-3",
      name: "Settings",
    }).maps;
    expect(renamed.maps.map((map) => map.name)).toEqual([
      "Characters",
      "Settings",
    ]);
  });

  test("blank names, unknown maps and no-op changes are refused or ignored", () => {
    refused(emptyMindMaps(), { kind: "create-map", name: "  ", topic: "x" });
    refused(plot(), { kind: "rename-map", mapId: "map-plot", name: "" });
    refused(plot(), { kind: "rename-map", mapId: "map-old", name: "Live" });
    const same = applyMindMapCommand(
      plot(),
      { kind: "rename-map", mapId: "map-plot", name: "Plot — 筋書き" },
      context(),
    );
    expect(same.changed).toBe(false);
  });
});

describe("editing branches", () => {
  test("adds children in sibling order and inserts siblings at a position", () => {
    const { maps, created } = run(
      plot(),
      {
        kind: "add-node",
        mapId: "map-plot",
        parentId: "node-plot",
        title: "Return",
      },
      {
        kind: "add-node",
        mapId: "map-plot",
        parentId: "node-plot",
        title: "Prologue",
        body: "Before",
        index: 0,
      },
      {
        kind: "edit-node",
        mapId: "map-plot",
        id: "node-ferry",
        title: "The night ferry",
        body: "Fog",
      },
    );
    expect(created).toEqual(["id-1", "id-2", undefined]);
    expect(outline(maps)).toEqual([
      "The storm year",
      "  Prologue",
      "  Arrival",
      "  Departure",
      "    The night ferry",
      "  Return",
    ]);
    expect(
      maps.maps[0]?.nodes.find((node) => node.id === "node-ferry")?.body,
    ).toBe("Fog");
  });

  test("moves and reparents nodes, keeping descendants attached", () => {
    const { maps } = run(
      plot(),
      {
        kind: "move-node",
        mapId: "map-plot",
        id: "node-act2",
        parentId: "node-plot",
        index: 0,
      },
      {
        kind: "move-node",
        mapId: "map-plot",
        id: "node-act1",
        parentId: "node-ferry",
        index: 0,
      },
    );
    expect(outline(maps)).toEqual([
      "The storm year",
      "  Departure",
      "    The ferry",
      "      Arrival",
    ]);
  });

  test("illegal moves are refused without partially changing the tree", () => {
    const maps = plot();
    const move = (id: string, parentId: string, index = 0): MindMapCommand => ({
      kind: "move-node",
      mapId: "map-plot",
      id,
      parentId,
      index,
    });
    refused(maps, move("node-plot", "node-act1"));
    refused(maps, move("node-act2", "node-act2"));
    refused(maps, move("node-act2", "node-ferry"));
    refused(maps, move("node-act1", "node-cut"));
    refused(maps, move("node-act1", "node-old"));
    refused(maps, move("node-act1", "node-act2", -1));
    refused(maps, move("node-act1", "node-act2", 0.5));
    refused(maps, { kind: "remove-node", mapId: "map-plot", id: "node-plot" });
    refused(maps, {
      kind: "add-node",
      mapId: "map-plot",
      parentId: "node-cut",
      title: "x",
    });
    refused(maps, {
      kind: "add-node",
      mapId: "map-plot",
      parentId: "node-act1",
      title: " ",
    });
    refused(maps, {
      kind: "edit-node",
      mapId: "map-plot",
      id: "node-act1",
      title: "",
      body: "",
    });
  });

  test("collapse, viewport and chapter links are saved layout and identity", () => {
    const { maps } = run(
      plot(),
      {
        kind: "set-collapsed",
        mapId: "map-plot",
        id: "node-act2",
        collapsed: false,
      },
      {
        kind: "set-viewport",
        mapId: "map-plot",
        viewport: { x: 99999, y: -3.4, zoom: 9000 },
      },
      {
        kind: "link-chapter",
        mapId: "map-plot",
        nodeId: "node-ferry",
        chapterId: LIVE,
      },
      {
        kind: "unlink-chapter",
        mapId: "map-plot",
        nodeId: "node-act1",
        chapterId: TRASHED,
      },
    );
    const map = maps.maps[0];
    expect(map?.viewport).toEqual({ x: 20000, y: -3, zoom: MAP_ZOOM.max });
    expect(map?.nodes.find((node) => node.id === "node-act2")?.collapsed).toBe(
      false,
    );
    expect(
      map?.nodes.find((node) => node.id === "node-ferry")?.chapterIds,
    ).toEqual([LIVE]);
    expect(
      map?.nodes.find((node) => node.id === "node-act1")?.chapterIds,
    ).toEqual([LIVE]);
    // New links need a live chapter; a link to a trashed chapter is kept.
    refused(maps, {
      kind: "link-chapter",
      mapId: "map-plot",
      nodeId: "node-ferry",
      chapterId: TRASHED,
    });
    expect(
      applyMindMapCommand(
        plot(),
        {
          kind: "link-chapter",
          mapId: "map-plot",
          nodeId: "node-act1",
          chapterId: TRASHED,
        },
        context(),
      ).changed,
    ).toBe(false);
    expect(
      applyMindMapCommand(
        plot(),
        {
          kind: "set-viewport",
          mapId: "map-plot",
          viewport: { x: Number.NaN, y: 0, zoom: Number.NaN },
        },
        context(),
      ).mindMaps.maps[0]?.viewport,
    ).toEqual({ x: 0, y: 0, zoom: MAP_ZOOM.initial });
  });
});

describe("removal and restoration", () => {
  test("removing a branch keeps descendants, order, links and layout; restoring returns it", () => {
    const start = plot();
    const removed = run(start, {
      kind: "remove-node",
      mapId: "map-plot",
      id: "node-act2",
    }).maps;
    const map = removed.maps[0];
    expect(outline(removed)).toEqual(["The storm year", "  Arrival"]);
    expect(map?.nodeTrash[1]).toEqual({
      nodes: start.maps[0]?.nodes.slice(2),
      index: 1,
      removedAt: NOW,
    });
    // Edits elsewhere since removal survive restoration.
    const restored = run(
      removed,
      {
        kind: "add-node",
        mapId: "map-plot",
        parentId: "node-plot",
        title: "Later",
      },
      { kind: "restore-node", mapId: "map-plot", id: "node-act2" },
      { kind: "restore-node", mapId: "map-plot", id: "node-cut" },
    ).maps;
    expect(outline(restored)).toEqual([
      "The storm year",
      "  Arrival",
      "  Cut subplot",
      "    Its scene",
      "  Departure",
      "    The ferry",
      "  Later",
    ]);
    expect(
      restored.maps[0]?.nodes.find((node) => node.id === "node-act2"),
    ).toEqual(start.maps[0]?.nodes[2]);
    expect(restored.maps[0]?.nodeTrash).toEqual([]);
  });

  test("a branch whose parent was removed later waits for that parent", () => {
    const { maps } = run(
      plot(),
      { kind: "remove-node", mapId: "map-plot", id: "node-ferry" },
      { kind: "remove-node", mapId: "map-plot", id: "node-act2" },
    );
    expect(() =>
      applyMindMapCommand(
        maps,
        { kind: "restore-node", mapId: "map-plot", id: "node-ferry" },
        context(),
      ),
    ).toThrow('Restore the branch "Departure" before restoring this one.');
    const back = run(
      maps,
      { kind: "restore-node", mapId: "map-plot", id: "node-act2" },
      { kind: "restore-node", mapId: "map-plot", id: "node-ferry" },
    ).maps;
    expect(back.maps[0]?.nodes).toEqual(plot().maps[0]?.nodes);
    refused(back, {
      kind: "restore-node",
      mapId: "map-plot",
      id: "node-ferry",
    });
  });

  test("removed maps keep everything and return to their place in the list", () => {
    const start = plot();
    const { maps } = run(
      start,
      { kind: "create-map", name: "Second", topic: "" },
      { kind: "remove-map", mapId: "map-plot" },
    );
    expect(maps.maps.map((map) => map.name)).toEqual(["Second"]);
    expect(maps.mapTrash[1]).toEqual({
      map: start.maps[0],
      index: 0,
      removedAt: NOW,
    });
    refused(maps, {
      kind: "add-node",
      mapId: "map-plot",
      parentId: "node-plot",
      title: "x",
    });
    const back = run(
      maps,
      { kind: "restore-map", mapId: "map-plot" },
      { kind: "restore-map", mapId: "map-old" },
    ).maps;
    expect(back.maps.map((map) => map.id)).toEqual([
      "map-old",
      "map-plot",
      "id-1",
    ]);
    expect(back.maps[1]).toEqual(start.maps[0]);
    refused(back, { kind: "restore-map", mapId: "map-plot" });
  });

  test("repeated remove and restore cycles keep identities stable", () => {
    let maps = plot();
    for (let cycle = 0; cycle < 3; cycle++)
      maps = run(
        maps,
        { kind: "remove-node", mapId: "map-plot", id: "node-act1" },
        { kind: "restore-node", mapId: "map-plot", id: "node-act1" },
      ).maps;
    expect(maps).toEqual(plot());
  });
});

describe("tree invariants", () => {
  const issues = (maps: MindMaps) =>
    mindMapIssues(maps, new Set([LIVE, TRASHED]));
  const broken = (change: (maps: MindMaps) => void) => {
    const maps = structuredClone(plot());
    change(maps);
    return issues(maps);
  };
  const live = (maps: MindMaps) => {
    const map = maps.maps[0];
    if (!map) throw new Error("Fixture map missing");
    return map;
  };

  test("the fixture and an empty collection are valid", () => {
    expect(issues(plot())).toEqual([]);
    expect(issues(emptyMindMaps())).toEqual([]);
  });

  test("roots, parents, cycles, identities and links are checked", () => {
    expect(
      broken((maps) =>
        live(maps).nodes.push({
          ...must(live(maps).nodes[0]),
          id: "second-root",
        }),
      ),
    ).toContain("A mind map needs exactly one central topic.");
    expect(
      broken((maps) => (must(live(maps).nodes[3]).parentId = "node-old")),
    ).toContain("A mind map's nodes do not form one tree.");
    expect(
      broken((maps) => {
        must(live(maps).nodes[2]).parentId = "node-ferry";
      }),
    ).toContain("A mind map's nodes do not form one tree.");
    expect(
      broken(
        (maps) =>
          (must(must(live(maps).nodeTrash[0]).nodes[0]).parentId = "nowhere"),
      ),
    ).toContain("A removed mind-map branch is not a recoverable tree.");
    expect(
      broken(
        (maps) =>
          (must(must(live(maps).nodeTrash[0]).nodes[1]).parentId = "node-plot"),
      ),
    ).toContain("A removed mind-map branch is not a recoverable tree.");
    expect(
      broken((maps) => (must(live(maps).nodes[1]).id = "node-cut")),
    ).toContain("Duplicate mind-map node identity.");
    expect(
      broken((maps) => (must(maps.mapTrash[0]).map.id = "map-plot")),
    ).toContain("Duplicate mind map identity.");
    expect(
      broken((maps) => must(live(maps).nodes[1]).chapterIds.push(LIVE)),
    ).toContain("A mind-map node links a chapter twice.");
    expect(
      broken((maps) => must(live(maps).nodes[1]).chapterIds.push("gone")),
    ).toContain("A mind-map node links an unknown chapter.");
  });

  test("deep maps validate, lay out and remove without recursion limits", () => {
    let maps = run(emptyMindMaps(), {
      kind: "create-map",
      name: "Deep",
      topic: "",
    }).maps;
    const map = must(maps.maps[0]);
    const nodes = [...map.nodes];
    for (let depth = 1; depth <= 3000; depth++)
      nodes.push({
        id: `deep-${depth}`,
        parentId: depth === 1 ? must(map.nodes[0]).id : `deep-${depth - 1}`,
        title: `Level ${depth}`,
        body: "",
        collapsed: false,
        chapterIds: [],
      });
    maps = { ...maps, maps: [{ ...map, nodes }] };
    expect(issues(maps)).toEqual([]);
    const layout = layoutMap(must(maps.maps[0]));
    expect(layout.nodes).toHaveLength(3001);
    expect(layout.edges).toHaveLength(3000);
    const removed = run(maps, {
      kind: "remove-node",
      mapId: map.id,
      id: "deep-1",
    }).maps;
    expect(removed.maps[0]?.nodes).toHaveLength(1);
    expect(removed.maps[0]?.nodeTrash[0]?.nodes).toHaveLength(3000);
  });
});

describe("transition preservation", () => {
  const reject = (current: MindMaps, next: MindMaps, message: RegExp) =>
    expect(() => validateMindMapsTransition(current, next)).toThrow(message);

  test("committed maps and nodes cannot disappear or change in trash", () => {
    const current = plot();
    const droppedMap = structuredClone(current);
    droppedMap.mapTrash = [];
    reject(current, droppedMap, /Mind maps must be preserved/);
    const droppedNode = structuredClone(current);
    must(droppedNode.maps[0]).nodes.pop();
    reject(current, droppedNode, /Mind map nodes must be preserved/);
    const droppedBranch = structuredClone(current);
    must(droppedBranch.maps[0]).nodeTrash = [];
    reject(current, droppedBranch, /must be restored unchanged/);
    const changedTrash = structuredClone(current);
    must(must(changedTrash.maps[0]).nodeTrash[0]).removedAt =
      "2026-12-11T00:00:00.000Z";
    reject(current, changedTrash, /trash cannot change/);
    const changedRestore = structuredClone(current);
    const [branch] = must(changedRestore.maps[0]).nodeTrash.splice(0, 1);
    must(changedRestore.maps[0]).nodes.push(
      ...must(branch).nodes.map((node) => ({ ...node, title: "Rewritten" })),
    );
    reject(current, changedRestore, /must be restored unchanged/);
  });

  test("new trash entries must hold saved, unchanged nodes at their position", () => {
    const current = plot();
    const removed = applyMindMapCommand(
      current,
      { kind: "remove-node", mapId: "map-plot", id: "node-act2" },
      context(),
    ).mindMaps;
    validateMindMapsTransition(current, removed);
    const moved = structuredClone(removed);
    must(must(moved.maps[0]).nodeTrash[1]).index = 0;
    reject(current, moved, /original position/);
    const unsaved = structuredClone(removed);
    must(must(must(unsaved.maps[0]).nodeTrash[1]).nodes[0]).title =
      "Never saved";
    reject(current, unsaved, /preserved unchanged/);
    const invented = structuredClone(current);
    must(invented.maps[0]).nodeTrash.push({
      nodes: [
        {
          id: "new",
          parentId: "node-plot",
          title: "x",
          body: "",
          collapsed: false,
          chapterIds: [],
        },
      ],
      index: 0,
      removedAt: NOW,
    });
    reject(current, invented, /before they are saved/);
  });
});

describe("structural keyboard moves", () => {
  test("up, down, indent and outdent produce valid moves or explain refusals", () => {
    const map = must(plot().maps[0]);
    const apply = (
      maps: MindMaps,
      id: string,
      move: Parameters<typeof structuralMove>[2],
    ) => {
      const result = structuralMove(must(maps.maps[0]), id, move);
      if (result.kind === "refused") throw new Error(result.message);
      return run(maps, result.command).maps;
    };
    expect(structuralMove(map, "node-plot", "down")).toEqual({
      kind: "refused",
      message: "The central topic cannot be moved.",
    });
    expect(structuralMove(map, "node-act1", "up")).toMatchObject({
      kind: "refused",
    });
    expect(structuralMove(map, "node-act1", "indent")).toMatchObject({
      kind: "refused",
    });
    expect(structuralMove(map, "node-act1", "outdent")).toMatchObject({
      kind: "refused",
    });
    expect(structuralMove(map, "node-act2", "down")).toMatchObject({
      kind: "refused",
    });
    expect(structuralMove(map, "missing", "down")).toMatchObject({
      kind: "refused",
    });
    let maps = apply(plot(), "node-act1", "down");
    expect(outline(maps)).toEqual([
      "The storm year",
      "  Departure",
      "    The ferry",
      "  Arrival",
    ]);
    maps = apply(maps, "node-act1", "up");
    maps = apply(maps, "node-act2", "indent");
    expect(outline(maps)).toEqual([
      "The storm year",
      "  Arrival",
      "    Departure",
      "      The ferry",
    ]);
    maps = apply(maps, "node-act2", "outdent");
    expect(outline(maps)).toEqual(outline(plot()));
  });
});

describe("layout", () => {
  test("hides collapsed descendants and centres parents on their children", () => {
    const map = must(plot().maps[0]);
    const collapsed = layoutMap(map);
    expect(collapsed.nodes.map((item) => item.node.id)).toEqual([
      "node-plot",
      "node-act1",
      "node-act2",
    ]);
    expect(collapsed.nodes[2]?.hasChildren).toBe(true);
    const [root, first, second] = collapsed.nodes;
    expect(must(root).y).toBe((must(first).y + must(second).y) / 2);
    expect(must(first).y).toBeLessThan(must(second).y);
    const expanded = layoutMap({
      ...map,
      nodes: map.nodes.map((node) => ({ ...node, collapsed: false })),
    });
    expect(expanded.nodes.map((item) => item.depth)).toEqual([0, 1, 1, 2]);
    expect(expanded.edges).toHaveLength(3);
    expect(layoutMap({ ...map, nodes: [] })).toEqual({
      nodes: [],
      edges: [],
      width: 0,
      height: 0,
    });
  });
});
