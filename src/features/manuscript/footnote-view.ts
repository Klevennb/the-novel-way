import type { Node } from "prosemirror-model";
import {
  NodeSelection,
  Plugin,
  PluginKey,
  type EditorState,
  type Transaction,
} from "prosemirror-state";
import {
  Decoration,
  DecorationSet,
  type EditorView,
  type NodeViewConstructor,
} from "prosemirror-view";
import {
  DEFAULT_MARKER_STYLE,
  markerLabel,
  type MarkerStyle,
} from "./marker-labels";

interface NumberSpec {
  footnoteNumber: number;
  footnoteLabel: string;
}

const markerStyleKey = new PluginKey<MarkerStyle>("markerStyle");
const caches: Record<MarkerStyle, WeakMap<Node, DecorationSet>> = {
  numbers: new WeakMap(),
  symbols: new WeakMap(),
};

/**
 * Number markers from 1 in reading order and label them in the book's
 * style; recomputed only for a new document or style.
 */
function numbers(doc: Node, style: MarkerStyle): DecorationSet {
  const cache = caches[style];
  const cached = cache.get(doc);
  if (cached) return cached;
  const decorations: Decoration[] = [];
  doc.descendants((node, position) => {
    if (node.type.name !== "footnote") return;
    const footnoteNumber = decorations.length + 1;
    decorations.push(
      Decoration.node(position, position + node.nodeSize, {}, {
        footnoteNumber,
        footnoteLabel: markerLabel(footnoteNumber, style),
      } satisfies NumberSpec),
    );
  });
  const set = DecorationSet.create(doc, decorations);
  cache.set(doc, set);
  return set;
}

/** The book's marker style, kept outside the document and its history. */
export const footnoteNumbers = (style: MarkerStyle = DEFAULT_MARKER_STYLE) =>
  new Plugin<MarkerStyle>({
    key: markerStyleKey,
    state: {
      init: () => style,
      apply: (transaction, current) =>
        transaction.getMeta(markerStyleKey) ?? current,
    },
    props: {
      decorations: (state) => numbers(state.doc, markerStyleOf(state)),
    },
  });

export const markerStyleOf = (state: EditorState): MarkerStyle =>
  markerStyleKey.getState(state) ?? DEFAULT_MARKER_STYLE;

/** Relabel every marker; changes no content and adds no undo step. */
export const withMarkerStyle = (
  transaction: Transaction,
  style: MarkerStyle,
): Transaction =>
  transaction.setMeta(markerStyleKey, style).setMeta("addToHistory", false);

function specOf(decorations: readonly Decoration[]): NumberSpec | undefined {
  for (const decoration of decorations) {
    const spec: Partial<NumberSpec> = decoration.spec;
    if (
      typeof spec.footnoteNumber === "number" &&
      typeof spec.footnoteLabel === "string"
    )
      return {
        footnoteNumber: spec.footnoteNumber,
        footnoteLabel: spec.footnoteLabel,
      };
  }
}

/**
 * A superscript showing the marker's label. A footnote's body appears as a
 * tooltip. Screen readers hear "Footnote" or "Citation" and the number; a
 * symbol is hidden from them, since symbol names are read inconsistently.
 */
export const footnoteNodeView: NodeViewConstructor = (
  initial,
  _view,
  _getPos,
  initialDecorations,
) => {
  const dom = document.createElement("sup");
  dom.className = "footnote-marker";
  const name = document.createElement("span");
  name.className = "visually-hidden";
  const label = document.createElement("span");
  dom.append(name, label);
  const draw = (node: Node, decorations: readonly Decoration[]) => {
    const cites = node.attrs.citationId !== null;
    dom.dataset.footnoteId = String(node.attrs.id);
    // Citation details live with the book and are shown when it is opened.
    if (cites) dom.dataset.citationId = String(node.attrs.citationId);
    else delete dom.dataset.citationId;
    dom.title = cites ? "" : String(node.attrs.body);
    const kind = cites ? "Citation " : "Footnote ";
    const spec = specOf(decorations);
    const number = String(spec?.footnoteNumber ?? "");
    const shown = spec?.footnoteLabel ?? "";
    // Numbers are read as they are shown; symbols get the number instead.
    const symbol = shown !== number;
    name.textContent = symbol ? `${kind}${number} ` : kind;
    label.textContent = shown;
    if (symbol) label.setAttribute("aria-hidden", "true");
    else label.removeAttribute("aria-hidden");
  };
  draw(initial, initialDecorations);
  return {
    dom,
    update(node, decorations) {
      if (node.type !== initial.type) return false;
      draw(node, decorations);
      return true;
    },
    ignoreMutation: () => true,
    stopEvent: () => false,
  };
};

/** Select a clicked marker and open its footnote, when opening is wired. */
export const footnoteClick =
  (opener: () => ((id: string) => void) | undefined) =>
  (
    view: EditorView,
    _position: number,
    node: Node,
    nodePosition: number,
    _event: MouseEvent,
    direct: boolean,
  ): boolean => {
    const open = opener();
    if (!direct || node.type.name !== "footnote" || !open) return false;
    // The click position can fall after the marker (its right half); only
    // the marker's own start position selects it.
    view.dispatch(
      view.state.tr.setSelection(
        NodeSelection.create(view.state.doc, nodePosition),
      ),
    );
    open(String(node.attrs.id));
    return true;
  };

/**
 * Open a clicked marker in a read-only view. Browsers find no caret position
 * in text that cannot be edited, so ProseMirror never reports such a click
 * to `handleClickOn`; the marker is found by its identity instead.
 */
export const footnoteReadOnlyClick =
  (opener: () => ((id: string) => void) | undefined) =>
  (view: EditorView, event: MouseEvent): boolean => {
    const open = opener();
    if (view.editable || !open || !(event.target instanceof Element))
      return false;
    const marker = event.target.closest<HTMLElement>(".footnote-marker");
    const id = marker?.dataset.footnoteId;
    if (!marker || !id || !view.dom.contains(marker)) return false;
    let position: number | undefined;
    view.state.doc.descendants((node, at) => {
      if (position !== undefined) return false;
      if (node.type.name === "footnote" && String(node.attrs.id) === id)
        position = at;
      return true;
    });
    if (position === undefined) return false;
    view.dispatch(
      view.state.tr.setSelection(
        NodeSelection.create(view.state.doc, position),
      ),
    );
    open(id);
    return true;
  };
