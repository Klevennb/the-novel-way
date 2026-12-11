import type {
  IdeaBoard,
  IdeaCard,
  IdeaCardKind,
  IdeaConnection,
} from "./idea-board";

/** A chapter as the board shows it: by identity, with its current title. */
export interface BoardChapter {
  id: string;
  title: string;
}

export const KIND_LABELS: Record<IdeaCardKind, string> = {
  character: "Character",
  place: "Place",
  scene: "Scene",
  idea: "Loose idea",
};

export function cardTitle(board: IdeaBoard, id: string): string {
  const card =
    board.cards.find((item) => item.id === id) ??
    board.cardTrash.find((item) => item.card.id === id)?.card;
  return card?.title ?? "Unknown card";
}

/** "Ada → Ben: loves", or "Ada → Ben (unlabeled)". */
export function describeConnection(
  board: IdeaBoard,
  connection: IdeaConnection,
): string {
  const ends = `${cardTitle(board, connection.sourceId)} → ${cardTitle(board, connection.targetId)}`;
  return connection.label
    ? `${ends}: ${connection.label}`
    : `${ends} (unlabeled)`;
}

/** Connections touching a card, described from that card's side. */
export function cardConnections(board: IdeaBoard, card: IdeaCard): string[] {
  return board.connections.flatMap((connection) => {
    const label = connection.label ? ` (${connection.label})` : "";
    if (connection.sourceId === card.id)
      return [`to ${cardTitle(board, connection.targetId)}${label}`];
    if (connection.targetId === card.id)
      return [`from ${cardTitle(board, connection.sourceId)}${label}`];
    return [];
  });
}

/**
 * A linked chapter keeps its identity. Chapters in trash are reported as
 * unavailable by their own title, never replaced by another chapter.
 */
export function chapterLabel(
  id: string,
  chapters: readonly BoardChapter[],
  removed: readonly BoardChapter[],
): { text: string; available: boolean } {
  const live = chapters.find((chapter) => chapter.id === id);
  if (live) return { text: live.title, available: true };
  const trashed = removed.find((chapter) => chapter.id === id);
  return {
    text: `${trashed?.title ?? "Unknown chapter"} (unavailable: in chapter trash)`,
    available: false,
  };
}
