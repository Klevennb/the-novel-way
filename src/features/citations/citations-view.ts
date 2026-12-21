import type { Citation } from "./citation";
import {
  CitationCommandError,
  type CitationChange,
  type CitationCommand,
} from "./citation-commands";
import { requiredElement } from "./citation-elements";
import { mountCitationForm, type CitationDraft } from "./citation-form";
import { focusCitationAction, renderCitationList } from "./citation-list";

/** What the page reads from the writing session. */
export interface CitationsSnapshot {
  bookId: string;
  citations: readonly Citation[];
  editable: boolean;
  status: "saved" | "unsaved" | "saving" | "failed";
  error?: string;
}

/** Injected by the writing workspace; the page never touches storage. */
export interface CitationsPorts {
  read(): CitationsSnapshot;
  /** Queue a validated command; throws with an author-facing message. */
  run(command: CitationCommand): Pick<CitationChange, "createdId" | "removed">;
  scheduleSave(): void;
  retry(): void;
  /** Unsubmitted text changed, so unsafe-work guards must refresh. */
  draftChanged(): void;
  /** Leave the page for the writing view of the same book. */
  close(): void;
}

export interface CitationsView {
  render(): void;
  /** Move focus to the page heading after it is shown. */
  focus(): void;
  hasUnsafeWork(): boolean;
  /** Unsubmitted citation text, tagged with the book it belongs to. */
  recoveryDraft(): unknown;
}

const STATUS = {
  saved: "Citations saved",
  unsaved: "Citation changes not saved yet",
  saving: "Saving citations…",
  failed: "Citation save failed",
} as const;

/**
 * The Citations and references page inside the writing workspace. A
 * rendering failure is contained here so writing and recovery stay usable.
 */
export function mountCitationsView(
  root: HTMLElement,
  ports: CitationsPorts,
): CitationsView {
  root.innerHTML = `<div data-citations-page>
    <h2 id="citations-heading" tabindex="-1">Citations and references</h2>
    <p><button type="button" data-back>Back to writing</button></p>
    <p data-ownership></p>
    <p><span data-save-status></span> <button type="button" data-retry hidden>Retry saving citations</button></p>
    <p data-save-error role="alert"></p>
    <p data-command-error role="alert"></p>
    <p class="visually-hidden" aria-live="polite" data-announce></p>
    <p data-undo hidden><span data-undo-message></span> <button type="button" data-undo-button>Undo delete</button></p>
    <div class="citations-columns">
      <section aria-labelledby="citation-list-heading"><h3 id="citation-list-heading">Sources</h3><p data-empty></p><ul class="citation-list" data-list aria-labelledby="citation-list-heading"></ul></section>
      <section data-form aria-labelledby="citation-form-heading"></section>
    </div></div>
    <div data-fallback hidden><h2>The citations page could not be displayed</h2><p>Your saved citations are unchanged and your writing remains available. Download a recovery copy, then retry.</p><button type="button" data-fallback-retry>Retry citations</button> <button type="button" data-fallback-back>Back to writing</button></div>`;
  const element = <T extends HTMLElement>(selector: string) =>
    requiredElement<T>(root, selector);
  const say = (selector: string, message: string) => {
    element(selector).textContent = message;
  };
  const list = element("[data-list]");
  let current = ports.read();
  let rendered = "";
  let undo: { bookId: string; citation: Citation; index: number } | undefined;

  const run = (command: CitationCommand, announcement: string) => {
    if (!ports.read().editable)
      throw new CitationCommandError(
        "Read-only. Take editing control to change citations; your entered details are retained.",
      );
    const result = ports.run(command);
    say("[data-command-error]", "");
    say("[data-announce]", announcement);
    ports.scheduleSave();
    return result;
  };
  const fail = (error: unknown) => {
    const message =
      error instanceof Error
        ? error.message
        : "The citation change failed. Your citations are unchanged.";
    if (error instanceof CitationCommandError && error.field)
      form.showError(message, error.field);
    else if (error instanceof CitationCommandError) form.showError(message);
    else say("[data-command-error]", message);
  };

  const submit = (draft: CitationDraft) => {
    const { editingId, ...fields } = draft;
    try {
      if (editingId === null) {
        const { createdId } = run(
          { kind: "add", fields },
          `Added “${fields.title.trim()}”.`,
        );
        form.reset();
        render();
        if (createdId) focusCitationAction(list, createdId, "edit");
      } else {
        run(
          { kind: "edit", id: editingId, fields },
          `Saved “${fields.title.trim()}”.`,
        );
        form.reset();
        render();
        focusCitationAction(list, editingId, "edit");
      }
    } catch (error) {
      fail(error);
    }
    ports.draftChanged();
  };
  const form = mountCitationForm(element("[data-form]"), submit, () => {
    const id = form.draft().editingId;
    form.reset();
    ports.draftChanged();
    if (id) focusCitationAction(list, id, "edit");
  });

  const edit = (id: string) => {
    const citation = current.citations.find((item) => item.id === id);
    if (!citation) return;
    if (form.hasUnsafeWork() && form.draft().editingId !== id) {
      say(
        "[data-command-error]",
        "Save or cancel the citation in the form before editing another.",
      );
      return;
    }
    say("[data-command-error]", "");
    form.edit(citation);
    form.focus();
  };
  const remove = (id: string) => {
    if (form.draft().editingId === id) {
      say(
        "[data-command-error]",
        "Save or cancel your changes to this citation before deleting it.",
      );
      return;
    }
    try {
      const title = current.citations.find((item) => item.id === id)?.title;
      const { removed } = run({ kind: "remove", id }, `Deleted “${title}”.`);
      if (removed) undo = { bookId: current.bookId, ...removed };
      render();
      element("[data-undo-button]").focus();
    } catch (error) {
      fail(error);
    }
  };
  const restore = () => {
    if (!undo) return;
    const { citation, index } = undo;
    try {
      run(
        { kind: "restore", citation, index },
        `Restored “${citation.title}”.`,
      );
      undo = undefined;
      render();
      focusCitationAction(list, citation.id, "edit");
    } catch (error) {
      fail(error);
    }
  };

  function renderParts(): void {
    current = ports.read();
    const { citations, editable, status, error, bookId } = current;
    if (undo && undo.bookId !== bookId) undo = undefined;
    say(
      "[data-ownership]",
      editable ? "" : "Read-only. Take editing control to change citations.",
    );
    say("[data-save-status]", STATUS[status]);
    element("[data-retry]").hidden = status !== "failed" || !editable;
    say(
      "[data-save-error]",
      status === "failed" && error
        ? `${error} Your citation changes are kept.`
        : "",
    );
    say(
      "[data-empty]",
      citations.length
        ? ""
        : "No citations yet. Add your first source with the form: a website, book, article or other source.",
    );
    element("[data-undo]").hidden = !undo;
    if (undo) say("[data-undo-message]", `Deleted “${undo.citation.title}”.`);
    element<HTMLButtonElement>("[data-undo-button]").disabled = !editable;
    form.setEditable(editable);
    // Rebuild the list only when it changes, so focus inside it survives
    // the frequent updates caused by writing in the editor.
    const key = JSON.stringify([citations, editable]);
    if (key !== rendered)
      renderCitationList(list, citations, editable, { edit, remove });
    rendered = key;
  }
  function render(): void {
    try {
      renderParts();
      element("[data-citations-page]").hidden = false;
      element("[data-fallback]").hidden = true;
    } catch (error) {
      rendered = "";
      console.error(
        "Citations page failed",
        error instanceof Error ? error.name : "Unknown error",
      );
      element("[data-citations-page]").hidden = true;
      element("[data-fallback]").hidden = false;
    }
  }
  element("[data-back]").addEventListener("click", () => ports.close());
  element("[data-fallback-back]").addEventListener("click", () =>
    ports.close(),
  );
  element("[data-fallback-retry]").addEventListener("click", render);
  element("[data-retry]").addEventListener("click", () => ports.retry());
  element("[data-undo-button]").addEventListener("click", restore);
  element("[data-form]").addEventListener("input", () => ports.draftChanged());
  render();
  return {
    render,
    focus: () => element("#citations-heading").focus(),
    hasUnsafeWork: () => form.hasUnsafeWork(),
    recoveryDraft: () => ({ bookId: current.bookId, form: form.draft() }),
  };
}
