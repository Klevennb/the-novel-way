import { refuse } from "./board-errors";
import type { IdeaBoard, TrashedIdeaConnection } from "./idea-board";

/**
 * Removing a card moves it, and every live connection touching it, into
 * persistent trash in one change. Connections already in trash stay single
 * records: removing their other endpoint never duplicates or rewrites them.
 */
export function removeCard(
  board: IdeaBoard,
  id: string,
  removedAt: string,
): IdeaBoard {
  const index = board.cards.findIndex((card) => card.id === id);
  const card =
    board.cards[index] ?? refuse("This card is no longer on the board.");
  const suspended: TrashedIdeaConnection[] = [];
  board.connections.forEach((connection, position) => {
    if (connection.sourceId === id || connection.targetId === id)
      suspended.push({
        connection,
        index: position,
        removedAt,
        reason: "endpoint-removed",
      });
  });
  return {
    cards: board.cards.filter((item) => item.id !== id),
    connections: board.connections.filter(
      (item) => !suspended.some((entry) => entry.connection === item),
    ),
    cardTrash: [...board.cardTrash, { card, index, removedAt }],
    connectionTrash: [...board.connectionTrash, ...suspended],
  };
}

const insertAt = <T>(items: T[], index: number, item: T): T[] => {
  const next = [...items];
  next.splice(Math.min(index, next.length), 0, item);
  return next;
};

/**
 * Restore a card unchanged at its original list index, clamped to the current
 * list. Connections suspended by endpoint removal return once both their
 * cards are live; connections the author removed stay removed.
 */
export function restoreCard(board: IdeaBoard, id: string): IdeaBoard {
  const entry =
    board.cardTrash.find((item) => item.card.id === id) ??
    refuse("This card is not in trash.");
  if (board.cards.some((card) => card.id === id))
    refuse("A card with this identity is already on the board.");
  const cards = insertAt(board.cards, entry.index, entry.card);
  const live = new Set(cards.map((card) => card.id));
  const returning = board.connectionTrash
    .filter(
      ({ connection, reason }) =>
        reason === "endpoint-removed" &&
        live.has(connection.sourceId) &&
        live.has(connection.targetId),
    )
    .sort((left, right) => left.index - right.index);
  let connections = board.connections;
  for (const item of returning)
    connections = insertAt(connections, item.index, item.connection);
  return {
    cards,
    connections,
    cardTrash: board.cardTrash.filter((item) => item !== entry),
    connectionTrash: board.connectionTrash.filter(
      (item) => !returning.includes(item),
    ),
  };
}

export function removeConnection(
  board: IdeaBoard,
  id: string,
  removedAt: string,
): IdeaBoard {
  const index = board.connections.findIndex((item) => item.id === id);
  const connection =
    board.connections[index] ??
    refuse("This connection is no longer on the board.");
  return {
    ...board,
    connections: board.connections.filter((item) => item.id !== id),
    connectionTrash: [
      ...board.connectionTrash,
      { connection, index, removedAt, reason: "explicit" },
    ],
  };
}

/** A connection returns only when both of its cards are on the board. */
export function restoreConnection(board: IdeaBoard, id: string): IdeaBoard {
  const entry =
    board.connectionTrash.find((item) => item.connection.id === id) ??
    refuse("This connection is not in trash.");
  const { sourceId, targetId } = entry.connection;
  for (const cardId of [sourceId, targetId])
    if (!board.cards.some((card) => card.id === cardId)) {
      const title =
        board.cardTrash.find((item) => item.card.id === cardId)?.card.title ??
        "its card";
      refuse(`Restore the card "${title}" before restoring this connection.`);
    }
  return {
    ...board,
    connections: insertAt(board.connections, entry.index, entry.connection),
    connectionTrash: board.connectionTrash.filter((item) => item !== entry),
  };
}
