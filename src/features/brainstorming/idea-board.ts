import { z } from "zod";

/**
 * The idea board is author-only brainstorming material embedded in the book
 * snapshot. Cards and connections keep stable identities; removed ones stay in
 * persistent trash with the context needed to restore them.
 */
export const IDEA_CARD_KINDS = ["character", "place", "scene", "idea"] as const;
export type IdeaCardKind = (typeof IDEA_CARD_KINDS)[number];

/** Saved card positions are whole board units inside this extent. */
export const BOARD_EXTENT = { width: 4000, height: 3000 } as const;

export interface BoardPosition {
  x: number;
  y: number;
}
export interface IdeaCard {
  id: string;
  kind: IdeaCardKind;
  title: string;
  body: string;
  position: BoardPosition;
  /** Stable chapter identities, never chapter positions. */
  chapterIds: string[];
}
export interface IdeaConnection {
  id: string;
  sourceId: string;
  targetId: string;
  /** Plain text; empty means unlabeled. */
  label: string;
}
export interface TrashedIdeaCard {
  card: IdeaCard;
  /** The card's list index when it was removed. */
  index: number;
  removedAt: string;
}
export type ConnectionRemovalReason = "explicit" | "endpoint-removed";
export interface TrashedIdeaConnection {
  connection: IdeaConnection;
  index: number;
  removedAt: string;
  /** Connections suspended by a removed card return with their endpoints. */
  reason: ConnectionRemovalReason;
}
export interface IdeaBoard {
  cards: IdeaCard[];
  connections: IdeaConnection[];
  cardTrash: TrashedIdeaCard[];
  connectionTrash: TrashedIdeaConnection[];
}

export function emptyIdeaBoard(): IdeaBoard {
  return { cards: [], connections: [], cardTrash: [], connectionTrash: [] };
}

const id = z.string().min(1);
const index = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const coordinate = (max: number) => z.number().int().min(0).max(max);
const cardSchema = z.strictObject({
  id,
  kind: z.enum(IDEA_CARD_KINDS),
  title: z.string().trim().min(1),
  body: z.string(),
  position: z.strictObject({
    x: coordinate(BOARD_EXTENT.width),
    y: coordinate(BOARD_EXTENT.height),
  }),
  chapterIds: z.array(id),
});
const connectionSchema = z.strictObject({
  id,
  sourceId: id,
  targetId: id,
  label: z.string(),
});

/** Shape only; graph references are checked by `ideaBoardIssues`. */
export const ideaBoardSchema = z.strictObject({
  cards: z.array(cardSchema),
  connections: z.array(connectionSchema),
  cardTrash: z.array(
    z.strictObject({ card: cardSchema, index, removedAt: z.iso.datetime() }),
  ),
  connectionTrash: z.array(
    z.strictObject({
      connection: connectionSchema,
      index,
      removedAt: z.iso.datetime(),
      reason: z.enum(["explicit", "endpoint-removed"]),
    }),
  ),
}) satisfies z.ZodType<IdeaBoard>;

export function allCards(board: IdeaBoard): IdeaCard[] {
  return [...board.cards, ...board.cardTrash.map((item) => item.card)];
}
export function allConnections(board: IdeaBoard): IdeaConnection[] {
  return [
    ...board.connections,
    ...board.connectionTrash.map((item) => item.connection),
  ];
}

const unique = (values: string[]) => new Set(values).size === values.length;

function connectionIssues(board: IdeaBoard): string[] {
  const issues: string[] = [];
  const live = new Set(board.cards.map((card) => card.id));
  const known = new Set(allCards(board).map((card) => card.id));
  if (!unique(allConnections(board).map((item) => item.id)))
    issues.push("Duplicate idea connection identity.");
  if (allConnections(board).some((item) => item.sourceId === item.targetId))
    issues.push("An idea connection joins a card to itself.");
  if (
    board.connections.some(
      (item) => !live.has(item.sourceId) || !live.has(item.targetId),
    )
  )
    issues.push("An active idea connection needs two available cards.");
  if (
    board.connectionTrash.some(
      ({ connection }) =>
        !known.has(connection.sourceId) || !known.has(connection.targetId),
    )
  )
    issues.push("A removed idea connection refers to an unknown card.");
  if (
    board.connectionTrash.some(
      ({ connection, reason }) =>
        reason === "endpoint-removed" &&
        live.has(connection.sourceId) &&
        live.has(connection.targetId),
    )
  )
    issues.push("A suspended idea connection has no removed card.");
  return issues;
}

/**
 * Graph reference problems in an otherwise well-formed board. `chapterIds`
 * holds every chapter the book keeps, live or in trash.
 */
export function ideaBoardIssues(
  board: IdeaBoard,
  chapterIds: ReadonlySet<string>,
): string[] {
  const issues: string[] = [];
  const cards = allCards(board);
  if (!unique(cards.map((card) => card.id)))
    issues.push("Duplicate idea card identity.");
  if (cards.some((card) => !unique(card.chapterIds)))
    issues.push("An idea card links a chapter twice.");
  if (cards.some((card) => card.chapterIds.some((id) => !chapterIds.has(id))))
    issues.push("An idea card links an unknown chapter.");
  return [...issues, ...connectionIssues(board)];
}
