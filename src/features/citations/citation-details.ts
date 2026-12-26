import { CITATION_KIND_LABELS, isLinkable, type Citation } from "./citation";

function detail(list: HTMLElement, term: string, value: string): void {
  if (!value) return;
  const dt = document.createElement("dt");
  dt.textContent = term;
  const dd = document.createElement("dd");
  dd.textContent = value;
  list.append(dt, dd);
}

/**
 * A citation's title, kind, details and web address, built with DOM text
 * APIs so saved text is never markup. Used by the list and wherever a
 * citation reference is opened, so both always show the current details.
 */
export function citationDetails(
  citation: Citation,
  headingTag: "h3" | "h4" | "h5",
): HTMLElement[] {
  const heading = document.createElement(headingTag);
  heading.textContent = citation.title;
  const kind = document.createElement("p");
  kind.className = "citation-kind";
  kind.textContent = CITATION_KIND_LABELS[citation.kind];
  const details = document.createElement("dl");
  detail(details, "Authors or creators", citation.creators);
  detail(details, "Publisher or publication", citation.publication);
  detail(details, "Date published", citation.published);
  detail(details, "Other details", citation.details);
  const parts: HTMLElement[] = [heading, kind, details];
  if (isLinkable(citation.url)) {
    const link = document.createElement("a");
    link.href = citation.url;
    link.textContent = citation.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer external";
    link.className = "citation-url";
    const paragraph = document.createElement("p");
    paragraph.append(link);
    parts.push(paragraph);
  }
  return parts;
}
