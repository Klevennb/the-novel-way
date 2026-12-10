import {
  BOARD_EXTENT,
  ideaBoardIssues,
  ideaBoardSchema,
  type BoardPosition,
  type IdeaBoard,
  type IdeaCard,
  type IdeaCardKind,
  type IdeaConnection,
} from "./idea-board";
import {
  removeCard,
  removeConnection,
  restoreCard,
  restoreConnection,
} from "./board-trash";
import { refuse } from "./board-errors";

export type IdeaBoardCommand =
  | {
      kind: "create-card";
      cardKind: IdeaCardKind;
      title: string;
      body: string;
      position?: BoardPosition;
    }
  | {
      kind: "edit-card";
      id: string;
      cardKind: IdeaCardKind;
      title: string;
      body: string;
    }
  | { kind: "move-card"; id: string; position: BoardPosition }
  | { kind: "reorder-card"; id: string; direction: "up" | "down" }
  | { kind: "remove-card" | "restore-card"; id: string }
  | {
      kind: "create-connection";
      sourceId: string;
      targetId: string;
      label: string;
    }
  | { kind: "edit-connection"; id: string; label: string }
  | { kind: "remove-connection" | "restore-connection"; id: string }
  | {
      kind: "link-chapter" | "unlink-chapter";
      cardId: string;
      chapterId: string;
    };

export interface IdeaBoardContext {
  id(): string;
  now(): string;
  /** Chapters a card may newly link to: the live manuscript. */
  liveChapterIds: ReadonlySet<string>;
  /** Every chapter the book keeps, live or in trash. */
  knownChapterIds: ReadonlySet<string>;
}
export interface IdeaBoardChange {
  board: IdeaBoard;
  changed: boolean;
  /** The created card or connection. */
  createdId?: string;
}

/** Board units between default card slots; cards are placed in a grid. */
const SLOT = { x: 40, y: 40, columns: 6, width: 220, height: 150 } as const;

export function nextCardPosition(board: IdeaBoard): BoardPosition {
  const slot = board.cards.length + board.cardTrash.length;
  return clampPosition({
    x: SLOT.x + (slot % SLOT.columns) * SLOT.width,
    y: SLOT.y + Math.floor(slot / SLOT.columns) * SLOT.height,
  });
}
export function clampPosition(position: BoardPosition): BoardPosition {
  const clamp = (value: number, max: number) =>
    Math.min(max, Math.max(0, Math.round(value)));
  return {
    x: clamp(position.x, BOARD_EXTENT.width),
    y: clamp(position.y, BOARD_EXTENT.height),
  };
}

function liveCard(board: IdeaBoard, id: string): IdeaCard {
  return (
    board.cards.find((card) => card.id === id) ??
    refuse("This card is no longer on the board. Restore it from trash first.")
  );
}
function liveConnection(board: IdeaBoard, id: string): IdeaConnection {
  return (
    board.connections.find((item) => item.id === id) ??
    refuse("This connection is no longer on the board.")
  );
}
const cardTitle = (title: string) =>
  title.trim() || refuse("Enter a card title.");
const replaceCard = (board: IdeaBoard, card: IdeaCard): IdeaBoard => ({
  ...board,
  cards: board.cards.map((item) => (item.id === card.id ? card : item)),
});

function changeCard(
  board: IdeaBoard,
  command: Extract<
    IdeaBoardCommand,
    { kind: "edit-card" | "move-card" | "reorder-card" }
  >,
): IdeaBoard {
  const card = liveCard(board, command.id);
  if (command.kind === "edit-card")
    return replaceCard(board, {
      ...card,
      kind: command.cardKind,
      title: cardTitle(command.title),
      body: command.body,
    });
  if (command.kind === "move-card") {
    const { x, y } = command.position;
    if (!Number.isFinite(x) || !Number.isFinite(y))
      refuse("Enter a whole-number board position.");
    return replaceCard(board, { ...card, position: clampPosition({ x, y }) });
  }
  const cards = [...board.cards];
  const from = cards.indexOf(card);
  const to = from + (command.direction === "up" ? -1 : 1);
  if (to < 0 || to >= cards.length) return board;
  cards.splice(from, 1);
  cards.splice(to, 0, card);
  return { ...board, cards };
}

function linkChapter(
  board: IdeaBoard,
  command: Extract<
    IdeaBoardCommand,
    { kind: "link-chapter" | "unlink-chapter" }
  >,
  context: IdeaBoardContext,
): IdeaBoard {
  const card = liveCard(board, command.cardId);
  const linked = card.chapterIds.includes(command.chapterId);
  if (command.kind === "unlink-chapter")
    return linked
      ? replaceCard(board, {
          ...card,
          chapterIds: card.chapterIds.filter((id) => id !== command.chapterId),
        })
      : board;
  if (linked) return board;
  if (!context.liveChapterIds.has(command.chapterId))
    refuse("Choose a chapter that is in the manuscript.");
  return replaceCard(board, {
    ...card,
    chapterIds: [...card.chapterIds, command.chapterId],
  });
}

function createConnection(
  board: IdeaBoard,
  command: Extract<IdeaBoardCommand, { kind: "create-connection" }>,
  id: string,
): IdeaBoard {
  liveCard(board, command.sourceId);
  liveCard(board, command.targetId);
  if (command.sourceId === command.targetId)
    refuse("Choose two different cards to connect.");
  const { sourceId, targetId } = command;
  return {
    ...board,
    connections: [
      ...board.connections,
      { id, sourceId, targetId, label: command.label.trim() },
    ],
  };
}

function apply(
  board: IdeaBoard,
  command: IdeaBoardCommand,
  context: IdeaBoardContext,
  createdId: string | undefined,
): IdeaBoard {
  switch (command.kind) {
    case "create-card":
      return {
        ...board,
        cards: [
          ...board.cards,
          {
            id: createdId ?? refuse("A new card needs an identity."),
            kind: command.cardKind,
            title: cardTitle(command.title),
            body: command.body,
            position: clampPosition(
              command.position ?? nextCardPosition(board),
            ),
            chapterIds: [],
          },
        ],
      };
    case "edit-card":
    case "move-card":
    case "reorder-card":
      return changeCard(board, command);
    case "remove-card":
      return removeCard(board, command.id, context.now());
    case "restore-card":
      return restoreCard(board, command.id);
    case "create-connection":
      return createConnection(
        board,
        command,
        createdId ?? refuse("A new connection needs an identity."),
      );
    case "edit-connection":
      return {
        ...board,
        connections: board.connections.map((item) =>
          item.id === liveConnection(board, command.id).id
            ? { ...item, label: command.label.trim() }
            : item,
        ),
      };
    case "remove-connection":
      return removeConnection(board, command.id, context.now());
    case "restore-connection":
      return restoreConnection(board, command.id);
    case "link-chapter":
    case "unlink-chapter":
      return linkChapter(board, command, context);
  }
}

/**
 * Apply one command to an immutable board and validate the complete result.
 * The input is never modified; a refused command throws and changes nothing.
 */
export function applyIdeaBoardCommand(
  board: IdeaBoard,
  command: IdeaBoardCommand,
  context: IdeaBoardContext,
): IdeaBoardChange {
  const creates =
    command.kind === "create-card" || command.kind === "create-connection";
  const createdId = creates ? context.id() : undefined;
  const next = apply(structuredClone(board), command, context, createdId);
  const parsed = ideaBoardSchema.safeParse(next);
  if (!parsed.success)
    refuse("The board change is invalid. Your board is unchanged.");
  if (ideaBoardIssues(next, context.knownChapterIds).length)
    refuse(
      "The board change would leave a connection or chapter link unresolved. Your board is unchanged.",
    );
  const changed = JSON.stringify(next) !== JSON.stringify(board);
  return { board: changed ? next : board, changed, createdId };
}
