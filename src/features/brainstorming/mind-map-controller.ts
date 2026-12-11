import type { MindMapCommand } from "./mind-map-commands";
import type { MindMap, MindMaps } from "./mind-map";
import type { BoardChapter } from "./board-labels";

/** What the mind-map presentation reads from the writing session. */
export interface MindMapsSnapshot {
  bookId: string;
  mindMaps: MindMaps;
  /** Live chapters in manuscript order. */
  chapters: BoardChapter[];
  /** Chapters in trash, so links to them can be shown as unavailable. */
  removedChapters: BoardChapter[];
  editable: boolean;
  status: "saved" | "unsaved" | "saving" | "failed";
  error?: string;
}

/** Injected by the writing workspace; the maps never touch storage. */
export interface MindMapPorts {
  read(): MindMapsSnapshot;
  /** Queue a validated command; throws with an author-facing message. */
  run(command: MindMapCommand): { createdId?: string };
  scheduleSave(): void;
  retry(): void;
  /** Unsubmitted form text changed, so unsafe-work guards must refresh. */
  draftChanged(): void;
}

/** Shared by the map chooser, canvas, outline, node panel and trash. */
export interface MapController {
  snapshot(): MindMapsSnapshot;
  /** The open map, if any map is live. */
  map(): MindMap | undefined;
  openMap(id: string): void;
  selectedNodeId(): string | undefined;
  /** Returns false when an unsaved node edit belongs to another node. */
  selectNode(id: string, focus?: boolean): boolean;
  /** Run a command and announce it; failures are shown and return undefined. */
  execute(
    command: MindMapCommand,
    announcement: string,
  ): { createdId?: string } | undefined;
  announce(message: string): void;
  focusNode(id: string): void;
  draftChanged(): void;
}

/** One focused part of the mind-map UI. */
export interface MapPart {
  render(snapshot: MindMapsSnapshot): void;
  hasUnsafeWork(): boolean;
  recoveryDraft(): unknown;
}
