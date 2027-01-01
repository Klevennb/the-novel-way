import {
  CITATION_KINDS,
  CITATION_KIND_LABELS,
  type Citation,
  TEXT_FIELDS,
  type CitationFields,
} from "./citation";
import { requiredElement } from "./citation-elements";

/** The fields the author has typed, kept until they are saved or cancelled. */
export interface CitationDraft extends CitationFields {
  /** The citation being edited, or null when adding a new one. */
  editingId: string | null;
}

export interface CitationForm {
  /** Text the author typed that is not yet in the collection. */
  hasUnsafeWork(): boolean;
  draft(): CitationDraft;
  /** Load a citation for editing. */
  edit(citation: Citation): void;
  /** Return to an empty "add" form. */
  reset(): void;
  setEditable(editable: boolean): void;
  showError(message: string, field?: keyof CitationFields): void;
  focus(): void;
}

const LABELS: Record<(typeof TEXT_FIELDS)[number], string> = {
  title: "Title",
  creators: "Authors or creators",
  publication: "Publisher or publication",
  published: "Date published",
  url: "Web address",
  details: "Other details",
};
const HINTS: Partial<Record<(typeof TEXT_FIELDS)[number], string>> = {
  publication: "A website name, publisher, journal or newspaper.",
  url: "Optional. Start with https:// or http://. Nothing is fetched.",
  details: "Optional. Edition, volume, pages or where to find the source.",
};
const EMPTY: CitationFields = {
  kind: "website",
  title: "",
  creators: "",
  publication: "",
  published: "",
  url: "",
  details: "",
};

function fieldMarkup(field: (typeof TEXT_FIELDS)[number]): string {
  const id = `citation-${field}`;
  const hint = HINTS[field];
  const described = hint ? ` aria-describedby="${id}-hint"` : "";
  const control =
    field === "details"
      ? `<textarea id="${id}" data-field="${field}"${described}></textarea>`
      : `<input id="${id}" data-field="${field}"${field === "url" ? ' type="url" inputmode="url" autocomplete="url"' : ' type="text"'}${field === "title" ? ' required aria-required="true"' : ""}${described}>`;
  return `<p><label for="${id}">${LABELS[field]}</label>${hint ? `<span class="citation-hint" id="${id}-hint">${hint}</span>` : ""}${control}</p>`;
}

/**
 * The add/edit form. It only collects and reports text; the page submits
 * commands. Text the author typed stays until it is saved or cancelled,
 * including when a command is refused or editing control is lost.
 */
export function mountCitationForm(
  root: HTMLElement,
  submit: (draft: CitationDraft) => void,
  cancel: () => void,
): CitationForm {
  root.innerHTML = `<h3 id="citation-form-heading" tabindex="-1">Add a citation</h3>
    <form novalidate data-citation-form>
      <p><label for="citation-kind">Source type</label><select id="citation-kind" data-field="kind">${CITATION_KINDS.map((kind) => `<option value="${kind}">${CITATION_KIND_LABELS[kind]}</option>`).join("")}</select></p>
      ${TEXT_FIELDS.map(fieldMarkup).join("")}
      <p data-form-error role="alert"></p>
      <p><button type="submit" data-submit data-main>Add citation</button> <button type="button" data-cancel hidden>Cancel editing</button></p>
    </form>`;
  const element = <T extends HTMLElement>(selector: string) =>
    requiredElement<T>(root, selector);
  const kind = element<HTMLSelectElement>("#citation-kind");
  const input = (field: (typeof TEXT_FIELDS)[number]) =>
    element<HTMLInputElement | HTMLTextAreaElement>(`#citation-${field}`);
  let editing: Citation | null = null;

  const values = (): CitationFields => {
    const fields: CitationFields = {
      ...EMPTY,
      kind: CITATION_KINDS.find((item) => item === kind.value) ?? "other",
    };
    for (const field of TEXT_FIELDS) fields[field] = input(field).value;
    return fields;
  };
  const fill = (fields: CitationFields) => {
    kind.value = fields.kind;
    for (const field of TEXT_FIELDS) input(field).value = fields[field];
  };
  const clearError = () => {
    element("[data-form-error]").textContent = "";
    for (const field of TEXT_FIELDS)
      input(field).removeAttribute("aria-invalid");
  };
  const setMode = () => {
    element("#citation-form-heading").textContent = editing
      ? "Edit citation"
      : "Add a citation";
    element("[data-submit]").textContent = editing
      ? "Save citation"
      : "Add citation";
    element("[data-cancel]").hidden = !editing;
  };
  const differs = (base: CitationFields) => {
    const current = values();
    return (
      current.kind !== base.kind ||
      TEXT_FIELDS.some((field) => current[field].trim() !== base[field])
    );
  };

  element<HTMLFormElement>("[data-citation-form]").addEventListener(
    "submit",
    (event) => {
      event.preventDefault();
      clearError();
      submit({ ...values(), editingId: editing?.id ?? null });
    },
  );
  element("[data-cancel]").addEventListener("click", cancel);

  return {
    hasUnsafeWork: () =>
      editing
        ? differs(editing)
        : TEXT_FIELDS.some((field) => input(field).value.trim() !== ""),
    draft: () => ({ ...values(), editingId: editing?.id ?? null }),
    edit(citation) {
      editing = citation;
      clearError();
      fill(citation);
      setMode();
    },
    reset() {
      editing = null;
      clearError();
      fill(EMPTY);
      setMode();
    },
    setEditable(editable) {
      for (const field of TEXT_FIELDS) input(field).readOnly = !editable;
      kind.disabled = !editable;
      element<HTMLButtonElement>("[data-submit]").disabled = !editable;
    },
    showError(message, field) {
      element("[data-form-error]").textContent = message;
      if (field && field !== "kind") {
        const target = input(field);
        target.setAttribute("aria-invalid", "true");
        target.focus();
      }
    },
    focus: () => element("#citation-form-heading").focus(),
  };
}
