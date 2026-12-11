/**
 * The idea board and mind maps: models and pure operations, for the book
 * feature to embed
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
export {
  MAP_PAN_LIMIT,
  MAP_ZOOM,
  allMaps,
  emptyMindMaps,
  mapNodes,
  mindMapIssues,
  mindMapsSchema,
} from "./mind-map";
export type {
  MapViewport,
  MindMap,
  MindMapNode,
  MindMaps,
  TrashedBranch,
  TrashedMindMap,
} from "./mind-map";
export { applyMindMapCommand, clampViewport } from "./mind-map-commands";
export type {
  MindMapChange,
  MindMapCommand,
  MindMapContext,
} from "./mind-map-commands";
export { MindMapCommandError } from "./mind-map-errors";
export { validateMindMapsTransition } from "./mind-map-transition";
export {
  brainstormingTrash,
  purgeBrainstormingTrash,
  vanishedBrainstormingKeys,
} from "./trash-expiry";
export type { BrainstormingTrashItem } from "./trash-expiry";

/** A copy is a book command because it changes the board, not the maps. */
export type MindMapAction =
  | import("./mind-map-commands").MindMapCommand
  | {
      kind: "copy-node-to-board";
      mapId: string;
      id: string;
    };
