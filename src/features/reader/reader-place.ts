import { firstReached } from "./reading-position";

/** The block and text offset shown at a reading line, from the DOM. */
export interface ShownPlace {
  blockId: string;
  offset: number;
}

/** Marker labels are controls, not reading text: offsets skip them. */
const outsideMarkers = (node: Node): number =>
  node.parentElement?.closest(".reader-marker")
    ? NodeFilter.FILTER_REJECT
    : NodeFilter.FILTER_ACCEPT;

/** Text nodes of a block in reading order, with their starting offsets. */
function textNodes(block: HTMLElement): { node: Text; start: number }[] {
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT, {
    acceptNode: outsideMarkers,
  });
  const nodes: { node: Text; start: number }[] = [];
  let start = 0;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!(node instanceof Text)) continue;
    nodes.push({ node, start });
    start += node.data.length;
  }
  return nodes;
}

/** The on-screen box of one character of a block's text. */
function characterBox(
  nodes: readonly { node: Text; start: number }[],
  offset: number,
): DOMRect | undefined {
  const found = nodes.findLast((item) => item.start <= offset);
  if (!found || offset - found.start >= found.node.data.length) return;
  const range = document.createRange();
  range.setStart(found.node, offset - found.start);
  range.setEnd(found.node, offset - found.start + 1);
  return range.getBoundingClientRect();
}

const blocksIn = (container: HTMLElement) => [
  ...container.querySelectorAll<HTMLElement>("[data-block-id]"),
];

/**
 * The first block reaching below `line` (a viewport y coordinate), and the
 * first character of it below that line. Coordinates are only used to find
 * semantic content; they are never stored.
 */
export function shownPlace(
  container: HTMLElement,
  line: number,
): ShownPlace | undefined {
  const block = blocksIn(container).find(
    (item) => item.getBoundingClientRect().bottom > line,
  );
  const blockId = block?.dataset.blockId;
  if (!block || !blockId) return;
  if (block.getBoundingClientRect().top >= line) return { blockId, offset: 0 };
  const nodes = textNodes(block);
  const length = nodes.reduce((total, item) => total + item.node.length, 0);
  const offset = firstReached(
    length,
    (index) => (characterBox(nodes, index)?.bottom ?? line) > line,
  );
  return { blockId, offset: offset >= length ? 0 : offset };
}

/** Scroll so the block, at the given text offset, starts at `line`. */
export function showPlace(
  container: HTMLElement,
  place: ShownPlace,
  line: number,
): boolean {
  const block = blocksIn(container).find(
    (item) => item.dataset.blockId === place.blockId,
  );
  if (!block) return false;
  const top =
    (place.offset > 0
      ? characterBox(textNodes(block), place.offset)?.top
      : undefined) ?? block.getBoundingClientRect().top;
  window.scrollTo({ top: window.scrollY + top - line, behavior: "instant" });
  return true;
}
