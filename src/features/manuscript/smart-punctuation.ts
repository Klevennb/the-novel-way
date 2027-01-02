import { Plugin, PluginKey, type EditorState } from "prosemirror-state";

/** What a typed character becomes, and how many characters before it go. */
export interface SmartReplacement {
  text: string;
  /** Characters just before the caret that the replacement takes over. */
  replaces: number;
}

/** After these, a quote opens: nothing, a space, a bracket or a dash. */
const OPENS_AFTER = /(?:^|[\s([{<\u2018\u201C\u2014\u2013-])$/u;

/**
 * Typographic quotes and dashes for one typed character, given the text of
 * the paragraph before the caret. A straight quote opens after a space,
 * bracket, dash or the start of the paragraph, and closes (or is an
 * apostrophe) anywhere else. A second hyphen makes an em dash. Anything
 * else is typed as it is.
 */
export function smartCharacter(
  before: string,
  typed: string,
): SmartReplacement | undefined {
  const opens = OPENS_AFTER.test(before);
  if (typed === '"') return { text: opens ? "\u201C" : "\u201D", replaces: 0 };
  if (typed === "'") return { text: opens ? "\u2018" : "\u2019", replaces: 0 };
  if (typed === "-" && before.endsWith("-"))
    return { text: "\u2014", replaces: 1 };
  return undefined;
}

/** The last conversion, undone by Backspace straight after it. */
interface Conversion {
  from: number;
  to: number;
  typed: string;
}
const key = new PluginKey<Conversion | null>("smart-punctuation");

/** The paragraph's text before the caret; inline nodes count as one mark. */
function textBefore(state: EditorState, from: number): string {
  const $from = state.doc.resolve(from);
  return $from.parent.textBetween(0, $from.parentOffset, undefined, "\uFFFC");
}

/**
 * Smart quotes and dashes while typing, when `enabled` says so. Pasted text
 * is left alone. Backspace right after a conversion puts back what was
 * typed, and undo removes the character, as with any typing.
 */
export function smartPunctuation(enabled: () => boolean): Plugin {
  return new Plugin<Conversion | null>({
    key,
    state: {
      init: () => null,
      apply: (tr, last) => {
        const meta = tr.getMeta(key) as Conversion | null | undefined;
        if (meta !== undefined) return meta;
        return tr.docChanged || tr.selectionSet ? null : last;
      },
    },
    props: {
      handleTextInput(view, from, to, text) {
        if (!enabled() || text.length !== 1 || from !== to) return false;
        const before = textBefore(view.state, from);
        const smart = smartCharacter(before, text);
        if (!smart) return false;
        const start = from - smart.replaces;
        const typed = before.slice(before.length - smart.replaces) + text;
        const tr = view.state.tr.insertText(smart.text, start, to);
        tr.setMeta(key, { from: start, to: start + smart.text.length, typed });
        view.dispatch(tr.scrollIntoView());
        return true;
      },
      handleKeyDown(view, event) {
        if (event.key !== "Backspace") return false;
        const last = key.getState(view.state);
        const { selection } = view.state;
        if (!last || !selection.empty || selection.from !== last.to)
          return false;
        const tr = view.state.tr.insertText(last.typed, last.from, last.to);
        tr.setMeta(key, null);
        view.dispatch(tr.scrollIntoView());
        return true;
      },
    },
  });
}
