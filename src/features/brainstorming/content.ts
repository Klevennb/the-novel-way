/**
 * The idea board's model and pure operations, for the book feature to embed
 * in its snapshot. Presentation lives behind `index.ts`.
 */
export {
  BOARD_EXTENT,
  IDEA_CARD_KINDS,
  allCards,
  allConnections,
  emptyIdeaBoard,
  ideaBoardIssues,
  ideaBoardSchema,
} from "./idea-board";
export type {
  BoardPosition,
  ConnectionRemovalReason,
  IdeaBoard,
  IdeaCard,
  IdeaCardKind,
  IdeaConnection,
  TrashedIdeaCard,
  TrashedIdeaConnection,
} from "./idea-board";
export {
  applyIdeaBoardCommand,
  clampPosition,
  nextCardPosition,
} from "./board-commands";
export type {
  IdeaBoardChange,
  IdeaBoardCommand,
  IdeaBoardContext,
} from "./board-commands";
export { IdeaBoardCommandError } from "./board-errors";
export { validateIdeaBoardTransition } from "./board-transition";
