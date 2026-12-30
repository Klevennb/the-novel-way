import { canRetrySave } from "./autosave";
import type { SaveStatus, WritingState } from "./writing-session";

/**
 * The save bar stays in view while the author scrolls the book, so a failed
 * save and its recovery actions are never thousands of pixels away. Only
 * `#save-status` is a live status; the error is an alert.
 */
export const saveBarMarkup = `<div id="save-bar" class="save-bar" data-state="saved"><p id="save-status" role="status" aria-live="polite"></p><p id="word-count"></p><p id="save-error" role="alert"></p><p id="save-retry-note" hidden>Trying again automatically. Keep this tab open, or download a recovery copy.</p><div class="save-bar-actions"><button type="button" id="retry" hidden>Retry save</button><button type="button" id="download">Download recovery copy</button><button type="button" id="download-saved" hidden>Download saved version</button></div></div>`;

const STATUS_WORDS: Record<SaveStatus, string> = {
  saved: "Saved",
  unsaved: "Unsaved",
  saving: "Saving…",
  failed: "Save failed",
};

/**
 * The save status in words. A private note that could not be applied
 * counts as a failure, and an unapplied picture or footnote as unsaved.
 */
export function saveStatusLabel(
  status: SaveStatus,
  pending: { notesFailed: boolean; editorUnsaved: boolean },
): string {
  if (pending.notesFailed) return "Save failed";
  if (pending.editorUnsaved) return "Unsaved";
  return STATUS_WORDS[status];
}

export interface SaveBarContent {
  /** The status in words: Saved, Unsaved, Saving… or Save failed. */
  label: string;
  /** Words in the open chapter. */
  words: number;
  state: Pick<WritingState, "status" | "access" | "conflict" | "error">;
  /** Whether a failed save will be tried again without the author acting. */
  retrying: boolean;
}

export function renderSaveBar(root: HTMLElement, content: SaveBarContent) {
  const part = <T extends HTMLElement>(selector: string): T => {
    const found = root.querySelector<T>(selector);
    if (!found) throw new Error(`Missing save bar control: ${selector}`);
    return found;
  };
  const { state } = content;
  const failed = content.label === "Save failed";
  part("#save-bar").dataset.state = failed
    ? "failed"
    : state.access === "editable"
      ? "editable"
      : "read-only";
  part("#save-status").textContent = content.label;
  part("#word-count").textContent = `${content.words} words`;
  part("#save-error").textContent = state.error ?? "";
  part("#save-retry-note").hidden = !(content.retrying && canRetrySave(state));
  part<HTMLButtonElement>("#retry").hidden = !canRetrySave(state);
  part<HTMLButtonElement>("#download-saved").hidden =
    !state.conflict && !state.error;
}
