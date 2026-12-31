/**
 * Keyboard shortcuts of the chapter editor, in ProseMirror key notation
 * ("Mod" is Command on Apple devices and Control elsewhere). They follow
 * the common word processors so writers can keep their habits.
 */
export const EDITOR_SHORTCUTS = {
  bold: "Mod-b",
  italic: "Mod-i",
  paragraph: "Mod-Alt-0",
  heading1: "Mod-Alt-1",
  heading2: "Mod-Alt-2",
  heading3: "Mod-Alt-3",
  "scene-break": "Mod-Enter",
  footnote: "Mod-Alt-f",
  /** Show the private note on the passage at the caret (as in Google Docs). */
  note: "Mod-Alt-m",
  undo: "Mod-z",
  redo: "Mod-y",
} as const;
export type EditorShortcut = keyof typeof EDITOR_SHORTCUTS;

/** The same platform test ProseMirror's keymap uses for "Mod". */
export const applePlatform =
  typeof navigator !== "undefined" &&
  /Mac|iP(hone|[oa]d)/.test(navigator.platform);

export interface ShortcutDescription {
  /** What a sighted author reads, such as "Ctrl+Alt+1" or "⌘⌥1". */
  text: string;
  /** The `aria-keyshortcuts` value, such as "Control+Alt+1". */
  aria: string;
}

const MAC_SYMBOLS: Record<string, string> = {
  Mod: "⌘",
  Alt: "⌥",
  Shift: "⇧",
};
const ARIA_NAMES: Record<string, (mac: boolean) => string> = {
  Mod: (mac) => (mac ? "Meta" : "Control"),
  Alt: () => "Alt",
  Shift: () => "Shift",
};

/** Describe one shortcut for the author's platform. */
export function describeShortcut(
  shortcut: EditorShortcut,
  mac: boolean,
): ShortcutDescription {
  return describeKeys(EDITOR_SHORTCUTS[shortcut], mac);
}

/** Describe keys in ProseMirror notation, such as "Mod-Shift-f". */
export function describeKeys(keys: string, mac: boolean): ShortcutDescription {
  const parts = keys.split("-");
  const key = parts.pop() ?? "";
  const shown = key.length === 1 ? key.toUpperCase() : key;
  const modifiers = parts;
  const text = mac
    ? modifiers.map((part) => MAC_SYMBOLS[part] ?? part).join("") + shown
    : [
        ...modifiers.map((part) => (part === "Mod" ? "Ctrl" : part)),
        shown,
      ].join("+");
  const aria = [
    ...modifiers.map((part) => ARIA_NAMES[part]?.(mac) ?? part),
    shown,
  ].join("+");
  return { text, aria };
}
