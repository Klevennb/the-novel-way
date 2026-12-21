import { CITATION_KIND_LABELS, isLinkable, type Citation } from "./citation";

export interface CitationListActions {
  edit(id: string): void;
  remove(id: string): void;
}

function detail(list: HTMLElement, term: string, value: string): void {
  if (!value) return;
  const dt = document.createElement("dt");
  dt.textContent = term;
  const dd = document.createElement("dd");
  dd.textContent = value;
  list.append(dt, dd);
}

/** One source, built with DOM text APIs so saved text is never markup. */
function citationItem(
  citation: Citation,
  actions: CitationListActions,
): HTMLLIElement {
  const item = document.createElement("li");
  item.dataset.citationId = citation.id;
  item.className = "citation-item";
  const heading = document.createElement("h4");
  heading.textContent = citation.title;
  const kind = document.createElement("p");
  kind.className = "citation-kind";
  kind.textContent = CITATION_KIND_LABELS[citation.kind];
  const details = document.createElement("dl");
  detail(details, "Authors or creators", citation.creators);
  detail(details, "Publisher or publication", citation.publication);
  detail(details, "Date published", citation.published);
  detail(details, "Other details", citation.details);
  item.append(heading, kind, details);
  if (isLinkable(citation.url)) {
    const link = document.createElement("a");
    link.href = citation.url;
    link.textContent = citation.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer external";
    link.className = "citation-url";
    const paragraph = document.createElement("p");
    paragraph.append(link);
    item.append(paragraph);
  }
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
