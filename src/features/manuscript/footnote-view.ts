import type { Node } from "prosemirror-model";
import { NodeSelection, Plugin } from "prosemirror-state";
import {
  Decoration,
  DecorationSet,
  type EditorView,
  type NodeViewConstructor,
} from "prosemirror-view";

interface NumberSpec {
  footnoteNumber: number;
}

const cache = new WeakMap<Node, DecorationSet>();

/** Number markers from 1 in reading order; recomputed only for new docs. */
function numbers(doc: Node): DecorationSet {
  const cached = cache.get(doc);
  if (cached) return cached;
  const decorations: Decoration[] = [];
  doc.descendants((node, position) => {
    if (node.type.name === "footnote")
      decorations.push(
        Decoration.node(position, position + node.nodeSize, {}, {
          footnoteNumber: decorations.length + 1,
        } satisfies NumberSpec),
      );
  });
  const set = DecorationSet.create(doc, decorations);
  cache.set(doc, set);
  return set;
}

export const footnoteNumbers = () =>
  new Plugin({ props: { decorations: (state) => numbers(state.doc) } });

function numberOf(decorations: readonly Decoration[]): number | undefined {
  for (const decoration of decorations) {
    const spec: Partial<NumberSpec> = decoration.spec;
    if (typeof spec.footnoteNumber === "number") return spec.footnoteNumber;
  }
}

/**
 * A superscript showing the marker's number. The body appears as a tooltip;
 * screen readers hear "Footnote" before the number.
 */
export const footnoteNodeView: NodeViewConstructor = (
  initial,
  _view,
  _getPos,
  initialDecorations,
) => {
  const dom = document.createElement("sup");
  dom.className = "footnote-marker";
  const label = document.createElement("span");
  label.className = "visually-hidden";
  label.textContent = "Footnote ";
  const number = document.createElement("span");
  dom.append(label, number);
  const draw = (node: Node, decorations: readonly Decoration[]) => {
    dom.dataset.footnoteId = String(node.attrs.id);
    dom.title = String(node.attrs.body);
    number.textContent = String(numberOf(decorations) ?? "");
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
    position: number,
    node: Node,
    _nodePosition: number,
    _event: MouseEvent,
    direct: boolean,
  ): boolean => {
    const open = opener();
    if (!direct || node.type.name !== "footnote" || !open) return false;
    view.dispatch(
      view.state.tr.setSelection(
        NodeSelection.create(view.state.doc, position),
      ),
    );
    open(String(node.attrs.id));
    return true;
  };
