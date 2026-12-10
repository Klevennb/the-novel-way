import type { Node } from "prosemirror-model";
import {
  NodeSelection,
  type EditorState,
  type Transaction,
} from "prosemirror-state";
import type { MediaBlock } from "./document";
import { editorSchema } from "./editor-schema";
import { documentSchema } from "./validation";
import { atomBlock } from "./conversion";

const MEDIA_KINDS = new Set(["picture", "picture-placeholder"]);

export function isMediaNode(node: Node | null | undefined): node is Node {
  return !!node && MEDIA_KINDS.has(node.type.name);
}

/** Canonical form of top-level picture and placeholder nodes. */
function canonical(nodes: Node[]): MediaBlock[] {
  return documentSchema
    .parse({
      version: 1,
      blocks: nodes.map(atomBlock),
    })
    .blocks.filter(
      (block): block is MediaBlock =>
        block.kind === "picture" || block.kind === "picture-placeholder",
    );
}

function editorNode(block: MediaBlock): Node {
  const [parsed] = documentSchema.parse({ version: 1, blocks: [block] }).blocks;
  if (parsed?.kind !== "picture" && parsed?.kind !== "picture-placeholder")
    throw new Error("Only pictures and placeholders can be placed here.");
  const { kind, ...attrs } = parsed;
  // Defaults clear the source a filled or reattached picture no longer has.
  return editorSchema.node(kind, attrs);
}

interface Located {
  node: Node;
  index: number;
  offset: number;
}
function locate(doc: Node, id: string): Located | undefined {
  let found: Located | undefined;
  doc.forEach((node, offset, index) => {
    if (node.attrs.id === id) found = { node, index, offset };
  });
  return found;
}
function locateMedia(doc: Node, id: string): Located {
  const found = locate(doc, id);
  if (!found || !isMediaNode(found.node))
    throw new Error("This picture is no longer in the chapter.");
  return found;
}
const select = (transaction: Transaction, position: number) =>
  transaction
    .setSelection(NodeSelection.create(transaction.doc, position))
    .scrollIntoView();

export function mediaBlocks(doc: Node): MediaBlock[] {
  const nodes: Node[] = [];
  doc.forEach((node) => {
    if (isMediaNode(node)) nodes.push(node);
  });
  return canonical(nodes);
}

export function selectedMedia(state: EditorState): MediaBlock | undefined {
  const { selection } = state;
  return selection instanceof NodeSelection && isMediaNode(selection.node)
    ? canonical([selection.node])[0]
    : undefined;
}

/** Insert after the block holding the selection, leaving prose intact. */
export function insertMedia(
  state: EditorState,
  block: MediaBlock,
): Transaction {
  if (locate(state.doc, block.id))
    throw new Error("A block with this identity already exists.");
  const node = editorNode(block);
  const { $to, to } = state.selection;
  const at = $to.depth ? $to.after(1) : to;
  return select(state.tr.insert(at, node), at);
}

/**
 * Change a picture or placeholder in place, including filling a placeholder
 * with a picture. The block identity, and so its notes, are unchanged.
 */
export function replaceMedia(
  state: EditorState,
  block: MediaBlock,
): Transaction {
  const { offset } = locateMedia(state.doc, block.id);
  const node = editorNode(block);
  return select(state.tr.setNodeMarkup(offset, node.type, node.attrs), offset);
}

/**
 * Move a picture past its neighbouring block. Only the picture node moves,
 * so passage positions inside the neighbouring prose map unchanged.
 */
export function moveMedia(
  state: EditorState,
  id: string,
  direction: -1 | 1,
): Transaction | undefined {
  const { node, index, offset } = locateMedia(state.doc, id);
  const neighbour = index + direction;
  if (neighbour < 0 || neighbour >= state.doc.childCount) return undefined;
  const transaction = state.tr.delete(offset, offset + node.nodeSize);
  const target =
    direction < 0
      ? offset - state.doc.child(neighbour).nodeSize
      : offset + state.doc.child(neighbour).nodeSize;
  return select(transaction.insert(target, node), target);
}

export function removeMedia(state: EditorState, id: string): Transaction {
  const { node, offset } = locateMedia(state.doc, id);
  return state.tr.delete(offset, offset + node.nodeSize).scrollIntoView();
}

export function selectMedia(state: EditorState, id: string): Transaction {
  return select(state.tr, locateMedia(state.doc, id).offset);
}

/** Editor position of a picture or placeholder, for scrolling to it. */
export function mediaPosition(doc: Node, id: string): number {
  return locateMedia(doc, id).offset;
}
