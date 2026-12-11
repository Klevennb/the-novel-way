import { allCards, type IdeaBoard, type IdeaCard } from "./idea-board";
import {
  allMaps,
  mapNodes,
  type MindMap,
  type MindMapNode,
  type MindMaps,
} from "./mind-map";

/** One removed brainstorming item that can later be removed permanently. */
export interface BrainstormingTrashItem {
  /** `card:`, `connection:`, `map:` or `branch:` followed by the identity. */
  key: string;
  kind: "card" | "connection" | "map" | "branch";
  title: string;
  removedAt: string;
  /** Keys that must go with this item, or the remainder would not validate. */
  requires: string[];
}

const cardTitle = (board: IdeaBoard, id: string) =>
  allCards(board).find((card) => card.id === id)?.title ?? "Removed card";

/**
 * Every top-level brainstorming trash entry. Branches removed inside a map
 * that is itself in the trash travel with that map and are not listed.
 */
export function brainstormingTrash(
  board: IdeaBoard,
  mindMaps: MindMaps,
): BrainstormingTrashItem[] {
  const cards = board.cardTrash.map(({ card, removedAt }) => ({
    key: `card:${card.id}`,
    kind: "card" as const,
    title: card.title,
    removedAt,
    // A connection suspended or removed with this card cannot outlive it.
    requires: board.connectionTrash
      .filter(
        ({ connection }) =>
          connection.sourceId === card.id || connection.targetId === card.id,
      )
      .map(({ connection }) => `connection:${connection.id}`),
  }));
  const connections = board.connectionTrash.map(
    ({ connection, removedAt }) => ({
      key: `connection:${connection.id}`,
      kind: "connection" as const,
      title: `${cardTitle(board, connection.sourceId)} → ${cardTitle(board, connection.targetId)}`,
      removedAt,
      requires: [],
    }),
  );
  const maps = mindMaps.mapTrash.map(({ map, removedAt }) => ({
    key: `map:${map.id}`,
    kind: "map" as const,
    title: map.name,
    removedAt,
    requires: [],
  }));
  const branches = mindMaps.maps.flatMap((map) =>
    map.nodeTrash.map(({ nodes, removedAt }) => {
      const ids = new Set(nodes.map((node) => node.id));
      return {
        key: `branch:${nodes[0]?.id ?? ""}`,
        kind: "branch" as const,
        title: nodes[0]?.title ?? "Removed branch",
        removedAt,
        // A branch removed earlier from inside this one names its parent here.
        requires: map.nodeTrash
          .filter((entry) => ids.has(entry.nodes[0]?.parentId ?? ""))
          .map((entry) => `branch:${entry.nodes[0]?.id ?? ""}`),
      };
    }),
  );
  return [...cards, ...connections, ...maps, ...branches];
}

/** Keys of items that no longer appear anywhere in `next`, live or removed. */
export function vanishedBrainstormingKeys(
  current: { ideaBoard: IdeaBoard; mindMaps: MindMaps },
  next: { ideaBoard: IdeaBoard; mindMaps: MindMaps },
): string[] {
  const cards = new Set(allCards(next.ideaBoard).map((card) => card.id));
  const connections = new Set(
    [
      ...next.ideaBoard.connections,
      ...next.ideaBoard.connectionTrash.map((item) => item.connection),
    ].map((connection) => connection.id),
  );
  const maps = new Set(allMaps(next.mindMaps).map((map) => map.id));
  const nodes = new Set(
    allMaps(next.mindMaps)
      .flatMap(mapNodes)
      .map((node) => node.id),
  );
  return brainstormingTrash(current.ideaBoard, current.mindMaps)
    .filter(({ key }) => {
      const [kind, id = ""] = key.split(/:(.*)/s);
      if (kind === "card") return !cards.has(id);
      if (kind === "connection") return !connections.has(id);
      if (kind === "map") return !maps.has(id);
      return !nodes.has(id);
    })
    .map((item) => item.key);
}

const unlinkCard = (card: IdeaCard, gone: ReadonlySet<string>): IdeaCard => ({
  ...card,
  chapterIds: card.chapterIds.filter((id) => !gone.has(id)),
});
const unlinkNode = (
  node: MindMapNode,
  gone: ReadonlySet<string>,
): MindMapNode => ({
  ...node,
  chapterIds: node.chapterIds.filter((id) => !gone.has(id)),
});
const unlinkMap = (map: MindMap, gone: ReadonlySet<string>): MindMap => ({
  ...map,
  nodes: map.nodes.map((node) => unlinkNode(node, gone)),
  nodeTrash: map.nodeTrash.map((entry) => ({
    ...entry,
    nodes: entry.nodes.map((node) => unlinkNode(node, gone)),
  })),
});

/**
 * Remove exactly the named trash entries and every link to chapters that are
 * being removed permanently. Live items keep their identity and position.
 */
export function purgeBrainstormingTrash(
  board: IdeaBoard,
  mindMaps: MindMaps,
  keys: ReadonlySet<string>,
  goneChapters: ReadonlySet<string>,
): { ideaBoard: IdeaBoard; mindMaps: MindMaps } {
  const ideaBoard: IdeaBoard = {
    cards: board.cards.map((card) => unlinkCard(card, goneChapters)),
    connections: board.connections,
    cardTrash: board.cardTrash
      .filter(({ card }) => !keys.has(`card:${card.id}`))
      .map((entry) => ({
        ...entry,
        card: unlinkCard(entry.card, goneChapters),
      })),
    connectionTrash: board.connectionTrash.filter(
      ({ connection }) => !keys.has(`connection:${connection.id}`),
    ),
  };
  const maps: MindMaps = {
    maps: mindMaps.maps.map((map) =>
      unlinkMap(
        {
          ...map,
          nodeTrash: map.nodeTrash.filter(
            ({ nodes }) => !keys.has(`branch:${nodes[0]?.id ?? ""}`),
          ),
        },
        goneChapters,
      ),
    ),
    mapTrash: mindMaps.mapTrash
      .filter(({ map }) => !keys.has(`map:${map.id}`))
      .map((entry) => ({ ...entry, map: unlinkMap(entry.map, goneChapters) })),
  };
  return { ideaBoard, mindMaps: maps };
}
