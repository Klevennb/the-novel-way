import type {
  AttachableAnchor,
  BookNote,
  PassageAnchor,
} from "./passage-notes";

export const passageAttachmentMarkup = `<section data-attachment aria-label="Note attachment"><p data-attachment-status></p><blockquote data-excerpt></blockquote><p data-context></p><button type="button" data-reveal>Go to passage</button><button type="button" data-reattach>Attach to selected passage</button><button type="button" data-reattach-picture>Attach to selected picture</button></section>`;

/** List label; chapter notes keep their plain title. */
export function noteLabel(note: BookNote): string {
  const title = note.title || "Untitled note";
  if (note.anchor.kind === "range") return `${title} — passage`;
  if (note.anchor.kind === "picture") return `${title} — picture`;
  if (note.anchor.kind === "detached") return `${title} — detached`;
  return title;
}

/** The passage whose text is shown, current or last known. */
function shownPassage(note: BookNote | undefined): PassageAnchor | undefined {
  if (note?.anchor.kind === "range") return note.anchor;
  if (note?.anchor.kind === "detached" && note.anchor.previous.kind === "range")
    return note.anchor.previous;
  return undefined;
}

function status(note: BookNote): string {
  switch (note.anchor.kind) {
    case "chapter":
      return "Attached to the whole chapter.";
    case "range":
      return "Attached to this passage:";
    case "picture":
      return "Attached to a picture in this chapter. Moving the picture keeps this attachment.";
    case "detached":
      return note.anchor.previous.kind === "picture"
        ? "Detached: the attached picture was removed. Select a picture or chapter text, then choose an Attach action."
        : "Detached: the attached passage was removed. Its last text is kept below. Select new chapter text, then choose Attach to selected passage.";
  }
}

/** Render the selected note's attachment using text content only. */
export function renderPassageAttachment(
  root: HTMLElement,
  note: BookNote | undefined,
  editable: boolean,
): void {
  const part = <T extends HTMLElement>(selector: string) => {
    const found = root.querySelector<T>(selector);
    if (!found) throw new Error(`Missing attachment control: ${selector}`);
    return found;
  };
  const section = part("[data-attachment]");
  section.hidden = !note;
  if (!note) return;
  const passage = shownPassage(note);
  section.dataset.state = note.anchor.kind;
  part("[data-attachment-status]").textContent = status(note);
  const excerpt = part("[data-excerpt]");
  const context = part("[data-context]");
  excerpt.hidden = context.hidden = !passage;
  excerpt.textContent = passage?.excerpt ?? "";
  context.textContent = passage
    ? `Context: …${passage.context.before}[${passage.excerpt}]${passage.context.after}…`
    : "";
  const reveal = part<HTMLButtonElement>("[data-reveal]");
  reveal.hidden =
    note.anchor.kind !== "range" && note.anchor.kind !== "picture";
  reveal.textContent =
    note.anchor.kind === "picture" ? "Go to picture" : "Go to passage";
  for (const selector of ["[data-reattach]", "[data-reattach-picture]"]) {
    const reattach = part<HTMLButtonElement>(selector);
    reattach.hidden = note.anchor.kind === "chapter";
    reattach.disabled = !editable;
  }
}

/** The surviving passage or picture a note can navigate to. */
export function attachedContent(
  note: BookNote | undefined,
): AttachableAnchor | undefined {
  return note?.anchor.kind === "range" || note?.anchor.kind === "picture"
    ? note.anchor
    : undefined;
}
