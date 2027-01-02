import {
  plainTextPaste,
  readPaste,
  type ManuscriptDocument,
  type PastedClipboard,
} from "../manuscript";
import { pasteNotice } from "./paste-notice";

/**
 * The note shown after a paste that left formatting out, and the decision
 * asked before pasting copied footnotes or pictures as plain text.
 */
export const pasteNoticeMarkup = `<span class="visually-hidden" aria-live="polite" data-paste-announcement></span><div class="paste-notice" hidden><p data-paste-message></p><button type="button" data-paste-dismiss>Dismiss</button></div>`;
export const pasteDialogMarkup = `<dialog aria-labelledby="paste-title"><h2 id="paste-title">Paste as plain text?</h2><p>The paste contains footnotes, citations or pictures copied from a manuscript, which can’t be pasted as copies. Your manuscript has not changed. Paste its plain text or cancel.</p><button data-plain data-main>Paste plain text</button><button data-cancel>Cancel paste</button></dialog>`;

export function mountPasteHandling(
  root: HTMLElement,
  ports: {
    paste(document: ManuscriptDocument): void;
    /** The chapter being written, so a decision cannot land in another. */
    identity(): string;
    canEdit(): boolean;
    focusEditor(): void;
    failed(error: unknown): void;
  },
) {
  const dialog = root.querySelector("#paste-title")?.closest("dialog");
  const box = root.querySelector<HTMLElement>(".paste-notice");
  const message = box?.querySelector<HTMLElement>("[data-paste-message]");
  const announcement = root.querySelector<HTMLElement>(
    "[data-paste-announcement]",
  );
  const plain = dialog?.querySelector<HTMLButtonElement>("[data-plain]");
  if (!dialog || !box || !message || !announcement || !plain)
    throw new Error("Missing paste controls");
  let pending = "";
  let pendingIdentity = "";

  const notify = (text: string) => {
    message.textContent = text;
    box.hidden = !text;
    // Cleared first, so the same note after a second paste is heard again.
    announcement.textContent = "";
    announcement.textContent = text;
  };
  const closeDialog = () => {
    pending = "";
    dialog.close();
    ports.focusEditor();
  };
  box.querySelector("[data-paste-dismiss]")?.addEventListener("click", () => {
    notify("");
    ports.focusEditor();
  });
  dialog.addEventListener("cancel", () => {
    pending = "";
  });
  dialog.querySelector("[data-cancel]")?.addEventListener("click", closeDialog);
  plain.addEventListener("click", () => {
    try {
      if (pendingIdentity !== ports.identity() || !ports.canEdit())
        throw new Error(
          "Editing control changed. Cancel and paste again after recovering your draft.",
        );
      if (pending) ports.paste(plainTextPaste(pending));
      closeDialog();
    } catch (error) {
      dialog.close();
      ports.failed(error);
    }
  });
  return {
    paste(clipboard: PastedClipboard) {
      const result = readPaste(clipboard);
      if (result.kind === "decision") {
        notify("");
        pending = result.text;
        pendingIdentity = ports.identity();
        plain.disabled = pending.length === 0;
        dialog.showModal();
        return;
      }
      ports.paste(result.document);
      notify(pasteNotice(result));
    },
    /** The editor reopened: a decision about an earlier paste lapses. */
    closeDecision() {
      if (dialog.open) closeDialog();
    },
    /** Another chapter or editing state: the last paste's note is stale. */
    clearNotice() {
      notify("");
    },
    dispose() {
      dialog.close();
    },
  };
}
