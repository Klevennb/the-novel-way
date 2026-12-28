import type { PictureLibrary } from "../media";
import {
  isReaderMarker,
  type ReaderBlock,
  type ReaderChapter,
  type ReaderMarker,
  type ReaderRun,
} from "./reader-content";

export type PictureDisplay = Pick<PictureLibrary, "display"> & {
  unavailableMessage?: string;
};
/** A picture the reader could not show, for an explicit summary. */
export type PictureProblem = "missing" | "damaged";

export const MISSING_PICTURE =
  "This picture's file is missing from this browser, so it cannot be shown. Restore a full backup that contains it, or replace the picture on the writing page.";
export const DAMAGED_PICTURE =
  "This picture's stored file is damaged and cannot be shown. Restore a full backup that contains it, or replace the picture on the writing page.";

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

/** The spoken name of a marker: its kind and number, in either style. */
export const markerName = (marker: ReaderMarker): string =>
  `${marker.kind === "footnote" ? "Footnote" : "Citation"} ${marker.number}`;

/**
 * A superscript button that opens the marker. Screen readers hear its name
 * with the number; a symbol label is hidden from them, as in the editor.
 */
function markerButton(marker: ReaderMarker): HTMLElement {
  const sup = element("sup", "reader-marker");
  const button = element("button");
  button.type = "button";
  button.dataset.markerId = marker.id;
  const name = element("span", "visually-hidden");
  const label = element("span");
  label.textContent = marker.label;
  const symbol = marker.label !== String(marker.number);
  const kind = marker.kind === "footnote" ? "Footnote" : "Citation";
  name.textContent = symbol ? `${kind} ${marker.number} ` : `${kind} `;
  if (symbol) label.setAttribute("aria-hidden", "true");
  button.append(name, label);
  sup.append(button);
  return sup;
}

/** Text is always set as text, never parsed as markup. */
function appendRuns(target: HTMLElement, runs: readonly ReaderRun[]): void {
  for (const run of runs) {
    if (isReaderMarker(run)) {
      target.append(markerButton(run));
      continue;
    }
    let node: Node = document.createTextNode(run.text);
    if (run.marks.includes("italic")) {
      const emphasis = element("em");
      emphasis.append(node);
      node = emphasis;
    }
    if (run.marks.includes("bold")) {
      const strong = element("strong");
      strong.append(node);
      node = strong;
    }
    target.append(node);
  }
}

const headingTags = { 1: "h3", 2: "h4", 3: "h5" } as const;

function picture(
  block: Extract<ReaderBlock, { kind: "picture" }>,
  pictures: PictureDisplay,
  problem: (kind: PictureProblem) => void,
): { node: HTMLElement; loaded: Promise<void> } {
  const figure = element(
    "figure",
    `reader-picture reader-picture--${block.width}`,
  );
  const image = element("img");
  image.alt = block.alt;
  image.decoding = "async";
  image.hidden = true;
  const error = element("p", "reader-picture-error");
  error.hidden = true;
  figure.append(image, error);
  if (block.caption) {
    const caption = element("figcaption");
    caption.textContent = block.caption;
    figure.append(caption);
  }
  const fail = (kind: PictureProblem) => {
    image.hidden = true;
    image.removeAttribute("src");
    error.textContent =
      pictures.unavailableMessage ??
      (kind === "missing" ? MISSING_PICTURE : DAMAGED_PICTURE);
    error.hidden = false;
    figure.classList.add("reader-picture--unavailable");
    problem(kind);
  };
  image.addEventListener("error", () => fail("damaged"), { once: true });
  const loaded = pictures.display(block.assetId).then(
    (shown) => {
      if (!shown) return fail("missing");
      // Intrinsic size first, so the layout is stable before the bytes decode.
      image.width = shown.width;
      image.height = shown.height;
      image.src = shown.url;
      image.hidden = false;
    },
    () => fail("damaged"),
  );
  return { node: figure, loaded };
}

function block(
  item: ReaderBlock,
  pictures: PictureDisplay,
  problem: (kind: PictureProblem) => void,
): { node: HTMLElement; loaded?: Promise<void> } {
  switch (item.kind) {
    case "paragraph": {
      const node = element("p");
      appendRuns(node, item.runs);
      return { node };
    }
    case "quotation": {
      const node = element("blockquote");
      appendRuns(node, item.runs);
      return { node };
    }
    case "heading": {
      const node = element(headingTags[item.level]);
      appendRuns(node, item.runs);
      return { node };
    }
    case "scene-break": {
      const node = element("hr", "scene-break");
      node.setAttribute("aria-label", "Scene break");
      return { node };
    }
    case "caption": {
      const node = element(
        "figure",
        "reader-picture reader-picture--caption-only",
      );
      const caption = element("figcaption");
      caption.textContent = item.caption;
      node.append(caption);
      return { node };
    }
    case "picture":
      return picture(item, pictures, problem);
  }
}

/**
 * Render a chapter's reading content. Every block element carries its block
 * ID so a reading position can be found again after any layout change.
 * `loaded` settles once every picture has its size or a shown problem.
 */
export function renderChapter(
  target: HTMLElement,
  chapter: ReaderChapter,
  pictures: PictureDisplay,
  problem: (kind: PictureProblem) => void,
): Promise<void> {
  const loads: Promise<void>[] = [];
  const nodes = chapter.blocks.map((item) => {
    const rendered = block(item, pictures, problem);
    rendered.node.dataset.blockId = item.id;
    if (rendered.loaded) loads.push(rendered.loaded);
    return rendered.node;
  });
  target.replaceChildren(...nodes);
  return Promise.all(loads).then(() => undefined);
}
