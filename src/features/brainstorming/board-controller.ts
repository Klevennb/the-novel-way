import type { IdeaBoardCommand } from "./board-commands";
import type { IdeaBoard } from "./idea-board";
import type { BoardChapter } from "./board-labels";

/** What the board presentation reads from the writing session. */
export interface IdeaBoardSnapshot {
  bookId: string;
  board: IdeaBoard;
  /** Live chapters in manuscript order. */
  chapters: BoardChapter[];
  /** Chapters in trash, so links to them can be shown as unavailable. */
  removedChapters: BoardChapter[];
  editable: boolean;
  status: "saved" | "unsaved" | "saving" | "failed";
  error?: string;
}

/** Injected by the writing workspace; the board never touches storage. */
export interface IdeaBoardPorts {
  read(): IdeaBoardSnapshot;
  /** Queue a validated command; throws with an author-facing message. */
  run(command: IdeaBoardCommand): { createdId?: string };
  scheduleSave(): void;
  retry(): void;
  /** Unsubmitted form text changed, so unsafe-work guards must refresh. */
  draftChanged(): void;
}

/** Shared by the card, connection, trash and presentation components. */
export interface BoardController {
  snapshot(): IdeaBoardSnapshot;
  selectedId(): string | undefined;
  /** Returns false when an unsaved card edit belongs to another card. */
  select(id: string, focus?: boolean): boolean;
  /** Run a command and announce it; failures are shown and return undefined. */
  execute(
    command: IdeaBoardCommand,
    announcement: string,
  ): { createdId?: string } | undefined;
  announce(message: string): void;
  focusCard(id: string): void;
  draftChanged(): void;
}

/** One focused part of the board UI. */
export interface BoardPart {
  render(snapshot: IdeaBoardSnapshot): void;
  hasUnsafeWork(): boolean;
  recoveryDraft(): unknown;
}

export function requiredElement<T extends Element = HTMLElement>(
  root: ParentNode,
  selector: string,
): T {
  const found = root.querySelector<T>(selector);
  if (!found) throw new Error(`Idea board control is missing: ${selector}`);
  return found;
}

/** Disable every control in `root` except those marked `data-always`. */
export function setEditable(root: ParentNode, editable: boolean): void {
  for (const control of root.querySelectorAll<
    | HTMLInputElement
    | HTMLSelectElement
    | HTMLButtonElement
    | HTMLTextAreaElement
  >("input, select, button, textarea"))
    if (!control.hasAttribute("data-always")) control.disabled = !editable;
}
