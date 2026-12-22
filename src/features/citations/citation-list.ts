import type { Citation } from "./citation";
import { citationDetails } from "./citation-details";

export interface CitationListActions {
  edit(id: string): void;
  remove(id: string): void;
}

/** One source with its edit and delete actions. */
function citationItem(
  citation: Citation,
  actions: CitationListActions,
): HTMLLIElement {
  const item = document.createElement("li");
  item.dataset.citationId = citation.id;
  item.className = "citation-item";
  item.append(...citationDetails(citation, "h4"));
  const controls = document.createElement("p");
  for (const [label, action] of [
    ["Edit", actions.edit],
    ["Delete", actions.remove],
  ] as const) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.dataset.action = label.toLowerCase();
    button.setAttribute("aria-label", `${label} “${citation.title}”`);
    button.addEventListener("click", () => action(citation.id));
    controls.append(button, " ");
  }
  item.append(controls);
  return item;
}

/** Replace the list with the collection, in its saved order. */
export function renderCitationList(
  list: HTMLElement,
  citations: readonly Citation[],
  editable: boolean,
  actions: CitationListActions,
): void {
  list.replaceChildren(
    ...citations.map((citation) => citationItem(citation, actions)),
  );
  for (const button of list.querySelectorAll<HTMLButtonElement>("button"))
    button.disabled = !editable;
}

export function focusCitationAction(
  list: HTMLElement,
  id: string,
  action: "edit" | "delete",
): void {
  list
    .querySelector<HTMLButtonElement>(
      `[data-citation-id="${CSS.escape(id)}"] [data-action="${action}"]`,
    )
    ?.focus();
}
