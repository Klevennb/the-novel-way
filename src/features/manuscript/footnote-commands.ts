import type { Node } from "prosemirror-model";
import {
  NodeSelection,
  TextSelection,
  type EditorState,
  type Transaction,
} from "prosemirror-state";
import { editorSchema } from "./editor-schema";
import { FOOTNOTE_BODY_LIMIT } from "./validation";
import { markerStyleOf } from "./footnote-view";
import {
  DEFAULT_MARKER_STYLE,
  markerLabel,
  type MarkerStyle,
} from "./marker-labels";

/**
 * A marker as the editor shows it, numbered in chapter reading order and
 * labeled in the book's style: a footnote with its text, or a reference to
 * one of the book's citations.
 */
export type Footnote = { id: string; number: number; label: string } & (
  { kind: "footnote"; body: string } | { kind: "citation"; citationId: string }
);

/** A footnote change the author can correct, with their text kept. */
export class FootnoteError extends Error {
  override name = "FootnoteError";
}

/** Refusals for a tab without editing control; content is unchanged. */
export const footnoteReadOnly = () =>
  new FootnoteError(
    "Take editing control to change footnotes. Your text is kept.",
  );
export const citationReadOnly = () =>
  new FootnoteError(
    "Take editing control to change citation references. Nothing was changed.",
  );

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

function asFootnote(node: Node, index: number, style: MarkerStyle): Footnote {
  const id = String(node.attrs.id);
  const number = index + 1;
  const label = markerLabel(number, style);
  const { body, citationId } = node.attrs;
  return citationId === null
    ? { id, number, label, kind: "footnote", body: String(body) }
    : { id, number, label, kind: "citation", citationId: String(citationId) };
}

export function editorFootnotes(
  doc: Node,
  style: MarkerStyle = DEFAULT_MARKER_STYLE,
): Footnote[] {
  return markers(doc).map(({ node }, index) => asFootnote(node, index, style));
}

const MISSING_FOOTNOTE =
  "This footnote is no longer in the chapter. Your text is kept; copy it before closing.";
const MISSING_REFERENCE =
  "This citation reference is no longer in the chapter. Nothing was changed.";

/** A marker of the given kind; a citation reference has a citation ID. */
function position(doc: Node, id: string, kind: Footnote["kind"]): number {
  const found = markers(doc).find(({ node }) => node.attrs.id === id);
  const cites = found?.node.attrs.citationId !== null;
  if (!found || cites !== (kind === "citation"))
    throw new FootnoteError(
      kind === "citation" ? MISSING_REFERENCE : MISSING_FOOTNOTE,
    );
  return found.position;
}

function citationIdentity(citationId: string): string {
  if (!citationId)
    throw new FootnoteError("Choose a citation from the book's sources.");
  return citationId;
}

/** The footnote whose marker is selected, if any. */
export function selectedFootnote(state: EditorState): Footnote | undefined {
  const { selection } = state;
  if (
    !(selection instanceof NodeSelection) ||
    selection.node.type.name !== "footnote"
  )
    return;
  return editorFootnotes(state.doc, markerStyleOf(state)).find(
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
  return insertMarker(state, "footnote", () => ({
    id,
    body: footnoteBody(body),
  }));
}

/** Cite a citation where the selection ends, as its own numbered marker. */
export function insertCitationReference(
  state: EditorState,
  citationId: string,
  id: string,
): Transaction {
  return insertMarker(state, "citation", () => ({
    id,
    citationId: citationIdentity(citationId),
  }));
}

function insertMarker(
  state: EditorState,
  kind: Footnote["kind"],
  attrs: () => Record<string, string>,
): Transaction {
  if (!canInsertFootnote(state))
    throw new FootnoteError(
      `Place the cursor in the chapter text, then add the ${kind === "citation" ? "citation" : "footnote"}.`,
    );
  const at = state.selection.to;
  const transaction = state.tr.insert(
    at,
    editorSchema.node("footnote", attrs()),
  );
  return transaction
    .setSelection(TextSelection.create(transaction.doc, at + 1))
    .scrollIntoView();
}

/** Point one reference at another citation; undefined when unchanged. */
export function retargetCitationReference(
  state: EditorState,
  id: string,
  citationId: string,
): Transaction | undefined {
  const at = position(state.doc, id, "citation");
  const next = citationIdentity(citationId);
  if (state.doc.nodeAt(at)?.attrs.citationId === next) return;
  return state.tr.setNodeAttribute(at, "citationId", next);
}

/** Replace a footnote's text; undefined when the text is unchanged. */
export function editFootnote(
  state: EditorState,
  id: string,
  body: string,
): Transaction | undefined {
  const at = position(state.doc, id, "footnote");
  const next = footnoteBody(body);
  if (state.doc.nodeAt(at)?.attrs.body === next) return;
  return state.tr.setNodeAttribute(at, "body", next);
}

/**
 * Remove a marker as one undoable step: a footnote with its text, or one
 * citation reference, leaving the citation and other references intact.
 */
export function removeFootnote(
  state: EditorState,
  id: string,
  kind: Footnote["kind"] = "footnote",
): Transaction {
  const at = position(state.doc, id, kind);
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
