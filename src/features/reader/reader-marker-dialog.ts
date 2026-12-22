import { citationDetails } from "../citations";
import type { ReaderMarker } from "./reader-content";
import { markerName } from "./reader-render";

export const MISSING_SOURCE =
  "This source is no longer in the book's citations, so its details cannot be shown.";

/** Footnote text keeps the author's line breaks; it is never markup. */
function footnoteText(body: string): HTMLElement[] {
  return body.split("\n").map((line) => {
    const paragraph = document.createElement("p");
    paragraph.textContent = line;
    return paragraph;
  });
}

function contentOf(marker: ReaderMarker): HTMLElement[] {
  if (marker.kind === "footnote") return footnoteText(marker.body);
  if (marker.citation) return citationDetails(marker.citation, "h3");
  const missing = document.createElement("p");
  missing.textContent = MISSING_SOURCE;
  return [missing];
}

export interface MarkerDialog {
  /** Show a marker's content; `back` runs however the dialog closes. */
  open(marker: ReaderMarker, back: () => void): void;
  /** Show newer saved content for the open marker. */
  update(marker: ReaderMarker): void;
  /** Close without returning to the marker, such as when it was removed. */
  dismiss(): void;
  readonly isOpen: boolean;
}

/**
 * A modal view of one footnote or cited source. It only reads saved
 * content: nothing here edits the book or fetches a web address.
 */
export function mountMarkerDialog(dialog: HTMLDialogElement): MarkerDialog {
  dialog.setAttribute("aria-labelledby", "reader-marker-title");
  dialog.innerHTML = `<h2 id="reader-marker-title"></h2><div class="reader-marker-content"></div><div class="reader-dialog-actions"><button type="button" data-back>Back to the text</button></div>`;
  const title = dialog.querySelector<HTMLElement>("h2");
  const content = dialog.querySelector<HTMLElement>(".reader-marker-content");
  const back = dialog.querySelector<HTMLButtonElement>("[data-back]");
  if (!title || !content || !back)
    throw new Error("Reader marker dialog is missing");
  let onBack: (() => void) | undefined;
  back.addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    const run = onBack;
    onBack = undefined;
    run?.();
  });
  const draw = (marker: ReaderMarker) => {
    title.textContent = markerName(marker);
    if (marker.label !== String(marker.number)) {
      const symbol = document.createElement("span");
      symbol.setAttribute("aria-hidden", "true");
      symbol.textContent = ` (${marker.label})`;
      title.append(symbol);
    }
    content.replaceChildren(...contentOf(marker));
  };
  return {
    open(marker, returnTo) {
      draw(marker);
      onBack = returnTo;
      if (!dialog.open) dialog.showModal();
      back.focus();
    },
    update: draw,
    dismiss() {
      onBack = undefined;
      if (dialog.open) dialog.close();
    },
    get isOpen() {
      return dialog.open;
    },
  };
}
