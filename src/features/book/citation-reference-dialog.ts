import { citationDetails } from "../citations";
import type { Citation } from "../citations/content";
import { FootnoteError, type Footnote } from "../manuscript";
import { titleMarker } from "./footnote-dialog-view";

/** The editor operations the dialog needs; changes are undoable edits. */
export interface CitationReferenceEditor {
  footnotes(): Footnote[];
  insertCitationReference(citationId: string): string;
  retargetCitationReference(id: string, citationId: string): boolean;
  removeCitationReference(id: string): void;
  returnToFootnote(id: string): void;
}
export interface CitationReferencePorts {
  editor(): CitationReferenceEditor | undefined;
  /** Book/chapter identity, rechecked before a change is applied. */
  identity(): string;
  editable(): boolean;
  /** The book's current citations, so details are never stale. */
  citations(): readonly Citation[];
  /** Return focus to the chapter text, keeping its selection. */
  focusEditor(): void;
  /** Visit the Citations and references page; `resume` runs on return. */
  addCitation(resume: () => void): void;
}
type Target =
  | { mode: "insert"; identity: string }
  | { mode: "open"; identity: string; id: string; citationId: string };

export const citationReferenceDialogMarkup = `<dialog id="citation-dialog" aria-labelledby="citation-dialog-title"><h2 id="citation-dialog-title"></h2><p data-cite-read-only>Read-only. Take editing control to change citation references.</p><div data-cite-details></div><p data-cite-empty>No citations yet. Add a source on the Citations and references page. Your place in the chapter is kept.</p><p data-cite-choose><label for="citation-choice"></label> <select id="citation-choice"></select></p><p data-cite-error role="alert"></p><div class="footnote-actions"><button type="button" data-cite-apply data-main></button><button type="button" data-cite-add>Add a citation</button><button type="button" data-cite-remove>Remove citation reference</button><button type="button" data-cite-close>Cancel</button></div></dialog><p class="visually-hidden" data-cite-announcer aria-live="polite"></p>`;

const MISSING =
  "This reference's source is no longer among the book's citations. The reference is kept unchanged: choose a source for it, remove it, or restore the citation.";

export function mountCitationReferenceDialog(
  root: HTMLElement,
  ports: CitationReferencePorts,
) {
  const part = <T extends HTMLElement>(selector: string): T => {
    const found = root.querySelector<T>(selector);
    if (!found) throw new Error(`Missing citation control: ${selector}`);
    return found;
  };
  const dialog = part<HTMLDialogElement>("#citation-dialog");
  const title = part("#citation-dialog-title");
  const readOnly = part("[data-cite-read-only]");
  const details = part("[data-cite-details]");
  const empty = part("[data-cite-empty]");
  const choose = part("[data-cite-choose]");
  const choiceLabel = part("label[for=citation-choice]");
  const choice = part<HTMLSelectElement>("#citation-choice");
  const error = part("[data-cite-error]");
  const apply = part<HTMLButtonElement>("[data-cite-apply]");
  const add = part<HTMLButtonElement>("[data-cite-add]");
  const remove = part<HTMLButtonElement>("[data-cite-remove]");
  const close = part<HTMLButtonElement>("[data-cite-close]");
  const announcer = part("[data-cite-announcer]");
  let target: Target | undefined;

  const fillChoices = (citations: readonly Citation[], selected?: string) => {
    choice.replaceChildren(
      ...citations.map((citation) => {
        const option = document.createElement("option");
        option.value = citation.id;
        option.textContent = citation.creators
          ? `${citation.title} — ${citation.creators}`
          : citation.title;
        return option;
      }),
    );
    if (selected && citations.some((item) => item.id === selected))
      choice.value = selected;
  };
  const show = (next: Target, heading: string, marker?: Footnote) => {
    target = next;
    const editable = ports.editable();
    const citations = ports.citations();
    const opening = next.mode === "open";
    const cited = opening
      ? citations.find((item) => item.id === next.citationId)
      : undefined;
    titleMarker(title, heading, marker);
    readOnly.hidden = editable;
    details.replaceChildren();
    if (opening) {
      if (cited) details.append(...citationDetails(cited, "h3"));
      else details.append(paragraph(MISSING));
    }
    fillChoices(citations, opening ? next.citationId : undefined);
    choiceLabel.textContent = opening ? "Cite a different source" : "Source";
    choose.hidden = !editable || !citations.length;
    empty.hidden = !editable || opening || citations.length > 0;
    apply.textContent = opening ? "Use this source" : "Insert citation";
    apply.hidden = choose.hidden;
    add.hidden = !editable || opening;
    remove.hidden = !editable || !opening;
    close.textContent = editable ? "Cancel" : "Close";
    error.textContent = "";
    announcer.textContent = "";
    dialog.showModal();
    (choose.hidden ? (add.hidden ? close : add) : choice).focus();
  };
  /** Close and put focus back on the reference, or the cursor for inserts. */
  const finish = (returnTo?: string) => {
    target = undefined;
    if (dialog.open) dialog.close();
    const editor = ports.editor();
    if (returnTo && editor) editor.returnToFootnote(returnTo);
    else ports.focusEditor();
  };
  const editor = (): CitationReferenceEditor => {
    const current = ports.editor();
    if (!current || target?.identity !== ports.identity())
      throw new FootnoteError(
        "The chapter changed while this citation was open. Close it and try again.",
      );
    return current;
  };
  const attempt = (change: () => void) => {
    try {
      change();
    } catch (failure) {
      error.textContent =
        failure instanceof FootnoteError
          ? failure.message
          : "The citation reference could not be changed. Nothing was changed.";
      if (!(failure instanceof FootnoteError))
        console.error(
          "Citation reference change failed",
          failure instanceof Error ? failure.name : "Unknown error",
        );
    }
  };
  const returnTarget = () => (target?.mode === "open" ? target.id : undefined);

  apply.addEventListener("click", () =>
    attempt(() => {
      if (!target) return;
      if (target.mode === "insert") {
        finish(editor().insertCitationReference(choice.value));
        announcer.textContent = "Citation added.";
        return;
      }
      const { id } = target;
      const changed = editor().retargetCitationReference(id, choice.value);
      finish(id);
      if (changed) announcer.textContent = "Citation source changed.";
    }),
  );
  remove.addEventListener("click", () =>
    attempt(() => {
      if (target?.mode !== "open") return;
      editor().removeCitationReference(target.id);
      finish();
      announcer.textContent = "Citation reference removed. Undo restores it.";
    }),
  );
  add.addEventListener("click", () => {
    const identity = target?.identity;
    target = undefined;
    dialog.close();
    ports.addCitation(() => {
      ports.focusEditor();
      // Resume citing only where the author left off.
      if (identity === ports.identity() && ports.editable()) openNew();
    });
  });
  close.addEventListener("click", () => finish(returnTarget()));
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    finish(returnTarget());
  });

  function openNew() {
    show({ mode: "insert", identity: ports.identity() }, "Cite a source");
  }
  return {
    /** Choose a citation to cite at the editor's selection. */
    openNew,
    /** Read, retarget or remove an existing reference by its identity. */
    open(id: string) {
      const marker = ports
        .editor()
        ?.footnotes()
        .find((item) => item.id === id);
      if (marker?.kind !== "citation") return;
      show(
        {
          mode: "open",
          identity: ports.identity(),
          id,
          citationId: marker.citationId,
        },
        `Citation ${marker.number}`,
        marker,
      );
    },
    dispose() {
      target = undefined;
      if (dialog.open) dialog.close();
    },
  };
}

function paragraph(text: string): HTMLParagraphElement {
  const element = document.createElement("p");
  element.textContent = text;
  return element;
}
