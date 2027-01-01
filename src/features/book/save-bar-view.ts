import { canRetrySave } from "./autosave";
import type { SaveStatus, WritingState } from "./writing-session";

/**
 * The save bar stays in view while the author scrolls the book, so a failed
 * save and its recovery actions are never thousands of pixels away. It
 * also holds the way in and out of focus mode, so that stays in view too.
 */
export const saveBarMarkup = `<div id="save-bar" class="save-bar" data-state="saved"><span id="save-announcement" aria-live="polite" aria-atomic="true" class="visually-hidden"></span><p id="save-status" role="status" aria-live="off"></p><p id="word-count"></p><p id="backup-notice" class="backup-notice" hidden></p><p id="save-error"></p><p id="save-pending" hidden><span data-pending-forms></span> <button type="button" id="show-pending"></button></p><p id="save-retry-note" hidden>Trying again automatically. Keep this tab open, or download a recovery copy.</p><div class="save-bar-actions"><button type="button" id="retry" hidden>Retry save</button><button type="button" id="download">Download recovery copy</button><button type="button" id="download-saved" hidden>Download saved version</button><button type="button" id="focus-mode">Focus mode</button></div></div>`;

const STATUS_WORDS: Record<SaveStatus, string> = {
  saved: "Saved",
  unsaved: "Unsaved",
  saving: "Saving…",
  failed: "Save failed",
};

/**
 * The save status in words. A private note that could not be applied
 * counts as a failure, and an unapplied picture or footnote, or a form whose
 * entries cannot be saved yet, as unsaved.
 */
export function saveStatusLabel(
  status: SaveStatus,
  pending: {
    notesFailed: boolean;
    editorUnsaved: boolean;
    formsPending?: boolean;
  },
): string {
  if (pending.notesFailed) return "Save failed";
  if (pending.editorUnsaved || pending.formsPending) return "Unsaved";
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
  /** Forms whose entries cannot be saved yet, by name. */
  pendingForms?: readonly string[];
}

/** "Book details not saved yet.", naming every waiting form. */
export function pendingFormsText(names: readonly string[]): string {
  if (!names.length) return "";
  const list =
    names.length === 1
      ? names[0]
      : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
  return `${list} not saved yet.`;
}

/** A retry passes through Saving before we know whether it recovered. */
function announceSave(region: HTMLElement, { label, state }: SaveBarContent) {
  let message = "";
  if (state.error || label === STATUS_WORDS.failed) {
    if (canRetrySave(state) || !state.error) region.dataset.failed = "true";
    else delete region.dataset.failed;
    message =
      state.error ??
      "Note changes could not be saved. Download a recovery copy.";
  } else if (state.status === "saving") {
    message = STATUS_WORDS.saving;
  } else if (label === STATUS_WORDS.saved && region.dataset.failed) {
    delete region.dataset.failed;
    message = "Changes saved.";
  } else if (
    label === STATUS_WORDS.saved &&
    region.textContent === "Changes saved."
  ) {
    return;
  }
  if (region.textContent !== message) region.textContent = message;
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
  // Focus mode hides the bar's actions until something goes wrong.
  const trouble = failed || !!state.conflict || !!state.error;
  if (trouble) part("#save-bar").dataset.trouble = "true";
  else delete part("#save-bar").dataset.trouble;
  announceSave(part("#save-announcement"), content);
  const status = part("#save-status");
  if (status.textContent !== content.label) status.textContent = content.label;
  part("#word-count").textContent = `${content.words} words`;
  part("#save-error").textContent = state.error ?? "";
  const waiting = content.pendingForms ?? [];
  part("#save-pending").hidden = !waiting.length;
  part("[data-pending-forms]").textContent = pendingFormsText(waiting);
  part("#show-pending").textContent = waiting.length
    ? `Go to ${waiting[0]}`
    : "";
  part("#save-retry-note").hidden = !(content.retrying && canRetrySave(state));
  part<HTMLButtonElement>("#retry").hidden = !canRetrySave(state);
  part<HTMLButtonElement>("#download-saved").hidden =
    !state.conflict && !state.error;
}

/**
 * Publish the save bar's height as `--save-bar-height` on `root`, so content
 * that sticks below it (the notes column) starts where the bar ends, even
 * when a failure message makes the bar wrap.
 */
export function trackSaveBarHeight(root: HTMLElement): () => void {
  const bar = root.querySelector<HTMLElement>("#save-bar");
  const View = root.ownerDocument.defaultView;
  if (!bar || !View || !("ResizeObserver" in View)) return () => {};
  const observer = new View.ResizeObserver(() => {
    root.style.setProperty("--save-bar-height", `${bar.offsetHeight}px`);
  });
  observer.observe(bar);
  return () => {
    observer.disconnect();
    root.style.removeProperty("--save-bar-height");
  };
}
