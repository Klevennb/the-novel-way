import type { Node } from "prosemirror-model";
import {
  NodeSelection,
  TextSelection,
  type EditorState,
  type Transaction,
} from "prosemirror-state";
import { editorSchema } from "./editor-schema";
import { FOOTNOTE_BODY_LIMIT } from "./validation";

/** A footnote as the editor shows it, numbered in chapter reading order. */
export interface Footnote {
  id: string;
  body: string;
  number: number;
}

/** A footnote change the author can correct, with their text kept. */
export class FootnoteError extends Error {
  override name = "FootnoteError";
}

/** Normalize typed footnote text, refusing blank or oversized text. */
export function footnoteBody(text: string): string {
  const body = text.replace(/\r\n?/g, "\n").trim();
  if (!body) throw new FootnoteError("Enter the footnote text.");
  if (body.length > FOOTNOTE_BODY_LIMIT)
    throw new FootnoteError(
      `Footnote text is limited to ${FOOTNOTE_BODY_LIMIT.toLocaleString("en-US")} characters.`,
    );
  return body;
}

function markers(doc: Node): { node: Node; position: number }[] {
  const found: { node: Node; position: number }[] = [];
  doc.descendants((node, position) => {
    if (node.type.name === "footnote") found.push({ node, position });
  });
  return found;
}

const asFootnote = (node: Node, index: number): Footnote => ({
  id: String(node.attrs.id),
  body: String(node.attrs.body),
  number: index + 1,
});

export function editorFootnotes(doc: Node): Footnote[] {
  return markers(doc).map(({ node }, index) => asFootnote(node, index));
}

function position(doc: Node, id: string): number {
  const found = markers(doc).find(({ node }) => node.attrs.id === id);
  if (!found)
    throw new FootnoteError(
      "This footnote is no longer in the chapter. Your text is kept; copy it before closing.",
    );
  return found.position;
}

/** The footnote whose marker is selected, if any. */
export function selectedFootnote(state: EditorState): Footnote | undefined {
  const { selection } = state;
  if (
    !(selection instanceof NodeSelection) ||
    selection.node.type.name !== "footnote"
  )
    return;
  return editorFootnotes(state.doc).find(
    (footnote) => footnote.id === selection.node.attrs.id,
  );
}

/** Whether the selection ends inside text, where a marker can go. */
export function canInsertFootnote(state: EditorState): boolean {
  return state.selection.$to.parent.inlineContent;
}

/**
 * Insert a marker where the selection ends, keeping every selected
 * character, and leave the cursor just after it.
 */
export function insertFootnote(
  state: EditorState,
  body: string,
  id: string,
): Transaction {
  if (!canInsertFootnote(state))
    throw new FootnoteError(
      "Place the cursor in the chapter text, then add the footnote.",
    );
  const at = state.selection.to;
  const transaction = state.tr.insert(
    at,
    editorSchema.node("footnote", { id, body: footnoteBody(body) }),
  );
  return transaction
    .setSelection(TextSelection.create(transaction.doc, at + 1))
    .scrollIntoView();
}

/** Replace a footnote's text; undefined when the text is unchanged. */
export function editFootnote(
  state: EditorState,
  id: string,
  body: string,
): Transaction | undefined {
  const at = position(state.doc, id);
  const next = footnoteBody(body);
  if (state.doc.nodeAt(at)?.attrs.body === next) return;
  return state.tr.setNodeAttribute(at, "body", next);
}

/** Remove a marker and its text as one undoable step. */
export function removeFootnote(state: EditorState, id: string): Transaction {
  const at = position(state.doc, id);
  const transaction = state.tr.delete(at, at + 1);
  return transaction
    .setSelection(TextSelection.create(transaction.doc, at))
    .scrollIntoView();
}

/** Return the cursor to just after a marker, the reference's place. */
export function returnToFootnote(
  state: EditorState,
  id: string,
): Transaction | undefined {
  const found = markers(state.doc).find(({ node }) => node.attrs.id === id);
  if (!found) return;
  return state.tr
    .setSelection(TextSelection.create(state.doc, found.position + 1))
    .scrollIntoView();
}

/**
 * Give copied or missing marker IDs fresh identities so each footnote stays
 * distinct; existing unique IDs are never changed.
 */
export function uniqueFootnoteIds(
  transaction: Transaction,
  newId: () => string,
): void {
  const seen = new Set<string>();
  for (const { node, position: at } of markers(transaction.doc)) {
    let id: unknown = node.attrs.id;
    if (typeof id !== "string" || !id || seen.has(id)) {
      id = newId();
      transaction.setNodeAttribute(at, "id", id);
    }
    if (typeof id === "string") seen.add(id);
  }
}
