import {
  MAP_PAN_LIMIT,
  MAP_ZOOM,
  initialViewport,
  mindMapIssues,
  mindMapsSchema,
  type MapViewport,
  type MindMap,
  type MindMaps,
} from "./mind-map";
import { refuseMap } from "./mind-map-errors";
import {
  insertChild,
  liveNode,
  moveNode,
  removeBranch,
  replaceNode,
  restoreBranch,
} from "./mind-map-nodes";

type MapScoped<Command> = Command & { mapId: string };
export type MindMapCommand =
  | { kind: "create-map"; name: string; topic: string }
  | MapScoped<{ kind: "rename-map"; name: string }>
  | MapScoped<{ kind: "remove-map" | "restore-map" }>
  | MapScoped<{
      kind: "add-node";
      parentId: string;
      title: string;
      body?: string;
      /** Sibling position; omitted means after the existing branches. */
      index?: number;
    }>
  | MapScoped<{ kind: "edit-node"; id: string; title: string; body: string }>
  | MapScoped<{
      kind: "move-node";
      id: string;
      parentId: string;
      index: number;
    }>
  | MapScoped<{ kind: "set-collapsed"; id: string; collapsed: boolean }>
  | MapScoped<{ kind: "remove-node" | "restore-node"; id: string }>
  | MapScoped<{
      kind: "link-chapter" | "unlink-chapter";
      nodeId: string;
      chapterId: string;
    }>
  | MapScoped<{ kind: "set-viewport"; viewport: MapViewport }>;

export interface MindMapContext {
  id(): string;
  now(): string;
  /** Chapters a node may newly link to: the live manuscript. */
  liveChapterIds: ReadonlySet<string>;
  /** Every chapter the book keeps, live or in trash. */
  knownChapterIds: ReadonlySet<string>;
}
export interface MindMapChange {
  mindMaps: MindMaps;
  changed: boolean;
  /** The created map or node. */
  createdId?: string;
}

const required = (text: string, message: string) =>
  text.trim() || refuseMap(message);

export function clampViewport(viewport: MapViewport): MapViewport {
  const clamp = (value: number, min: number, max: number) =>
    Number.isFinite(value)
      ? Math.min(max, Math.max(min, Math.round(value)))
      : 0;
  const zoom = Number.isFinite(viewport.zoom)
    ? clamp(viewport.zoom, MAP_ZOOM.min, MAP_ZOOM.max)
    : MAP_ZOOM.initial;
  return {
    x: clamp(viewport.x, -MAP_PAN_LIMIT, MAP_PAN_LIMIT),
    y: clamp(viewport.y, -MAP_PAN_LIMIT, MAP_PAN_LIMIT),
    zoom,
  };
}

function liveMap(mindMaps: MindMaps, id: string): MindMap {
  return (
    mindMaps.maps.find((map) => map.id === id) ??
    refuseMap(
      "This mind map is no longer available. Restore it from trash first.",
    )
  );
}

function changeMap(
  mindMaps: MindMaps,
  mapId: string,
  change: (map: MindMap) => MindMap,
): MindMaps {
  const map = liveMap(mindMaps, mapId);
  const next = change(map);
  return {
    ...mindMaps,
    maps: mindMaps.maps.map((item) => (item.id === mapId ? next : item)),
  };
}

function linkChapter(
  map: MindMap,
  command: Extract<MindMapCommand, { kind: "link-chapter" | "unlink-chapter" }>,
  context: MindMapContext,
): MindMap {
  const node = liveNode(map, command.nodeId);
  const linked = node.chapterIds.includes(command.chapterId);
  if (command.kind === "unlink-chapter")
    return linked
      ? replaceNode(map, {
          ...node,
          chapterIds: node.chapterIds.filter((id) => id !== command.chapterId),
        })
      : map;
  if (linked) return map;
  if (!context.liveChapterIds.has(command.chapterId))
    refuseMap("Choose a chapter that is in the manuscript.");
  return replaceNode(map, {
    ...node,
    chapterIds: [...node.chapterIds, command.chapterId],
  });
}

function mapNode(
  map: MindMap,
  command: Exclude<
    MindMapCommand,
    { kind: "create-map" | "rename-map" | "remove-map" | "restore-map" }
  >,
  context: MindMapContext,
  createdId: string | undefined,
): MindMap {
  switch (command.kind) {
    case "add-node": {
      liveNode(map, command.parentId);
      const node = {
        id: createdId ?? refuseMap("A new node needs an identity."),
        parentId: command.parentId,
        title: required(command.title, "Enter a node title."),
        body: command.body ?? "",
        collapsed: false,
        chapterIds: [],
      };
      return {
        ...map,
        nodes: insertChild(map.nodes, node, command.index ?? Infinity),
      };
    }
    case "edit-node":
      return replaceNode(map, {
        ...liveNode(map, command.id),
        title: required(command.title, "Enter a node title."),
        body: command.body,
      });
    case "move-node":
      return moveNode(map, command.id, command.parentId, command.index);
    case "set-collapsed":
      return replaceNode(map, {
        ...liveNode(map, command.id),
        collapsed: command.collapsed,
      });
    case "remove-node":
      return removeBranch(map, command.id, context.now());
    case "restore-node":
      return restoreBranch(map, command.id);
    case "link-chapter":
    case "unlink-chapter":
      return linkChapter(map, command, context);
    case "set-viewport":
      return { ...map, viewport: clampViewport(command.viewport) };
  }
}

function createMap(
  mindMaps: MindMaps,
  command: Extract<MindMapCommand, { kind: "create-map" }>,
  mapId: string,
  rootId: string,
): MindMaps {
  const name = required(command.name, "Enter a map name.");
  const map: MindMap = {
    id: mapId,
    name,
    nodes: [
      {
        id: rootId,
        parentId: null,
        title: command.topic.trim() || name,
        body: "",
        collapsed: false,
        chapterIds: [],
      },
    ],
    viewport: initialViewport(),
    nodeTrash: [],
  };
  return { ...mindMaps, maps: [...mindMaps.maps, map] };
}

function removeMap(
  mindMaps: MindMaps,
  mapId: string,
  removedAt: string,
): MindMaps {
  const map = liveMap(mindMaps, mapId);
  return {
    maps: mindMaps.maps.filter((item) => item !== map),
    mapTrash: [
      ...mindMaps.mapTrash,
      { map, index: mindMaps.maps.indexOf(map), removedAt },
    ],
  };
}

function restoreMap(mindMaps: MindMaps, mapId: string): MindMaps {
  const entry =
    mindMaps.mapTrash.find((item) => item.map.id === mapId) ??
    refuseMap("This mind map is not in trash.");
  const maps = [...mindMaps.maps];
  maps.splice(Math.min(entry.index, maps.length), 0, entry.map);
  return {
    maps,
    mapTrash: mindMaps.mapTrash.filter((item) => item !== entry),
  };
}

function apply(
  mindMaps: MindMaps,
  command: MindMapCommand,
  context: MindMapContext,
): { mindMaps: MindMaps; createdId?: string } {
  switch (command.kind) {
    case "create-map": {
      const createdId = context.id();
      return {
        mindMaps: createMap(mindMaps, command, createdId, context.id()),
        createdId,
      };
    }
    case "rename-map":
      return {
        mindMaps: changeMap(mindMaps, command.mapId, (map) => ({
          ...map,
          name: required(command.name, "Enter a map name."),
        })),
      };
    case "remove-map":
      return { mindMaps: removeMap(mindMaps, command.mapId, context.now()) };
    case "restore-map":
      return { mindMaps: restoreMap(mindMaps, command.mapId) };
    default: {
      const createdId = command.kind === "add-node" ? context.id() : undefined;
      return {
        mindMaps: changeMap(mindMaps, command.mapId, (map) =>
          mapNode(map, command, context, createdId),
        ),
        createdId,
      };
    }
  }
}

/**
 * Apply one command to immutable mind maps and validate the complete result.
 * The input is never modified; a refused command throws and changes nothing.
 */
export function applyMindMapCommand(
  mindMaps: MindMaps,
  command: MindMapCommand,
  context: MindMapContext,
): MindMapChange {
  const result = apply(structuredClone(mindMaps), command, context);
  if (!mindMapsSchema.safeParse(result.mindMaps).success)
    refuseMap("The mind map change is invalid. Your maps are unchanged.");
  if (mindMapIssues(result.mindMaps, context.knownChapterIds).length)
    refuseMap(
      "The mind map change would break a map's tree or a chapter link. Your maps are unchanged.",
    );
  const changed = JSON.stringify(result.mindMaps) !== JSON.stringify(mindMaps);
  return {
    mindMaps: changed ? result.mindMaps : mindMaps,
    changed,
    createdId: result.createdId,
  };
}
