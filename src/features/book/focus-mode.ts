import { applePlatform, describeKeys } from "../manuscript";
import type { ViewChoicesState } from "./view-choices";

/** Ctrl+Shift+F, or ⌘⇧F: the keys Google Docs uses to hide its menus. */
export const FOCUS_KEYS = "Mod-Shift-f";

type Keys = Pick<
  KeyboardEvent,
  "ctrlKey" | "metaKey" | "shiftKey" | "altKey" | "code"
>;
export function isFocusShortcut(event: Keys, mac: boolean): boolean {
  const mod = mac
    ? event.metaKey && !event.ctrlKey
    : event.ctrlKey && !event.metaKey;
  return mod && event.shiftKey && !event.altKey && event.code === "KeyF";
}

export interface FocusMode {
  /** Show or hide the page around the text, after the page changes. */
  render(): void;
  /** Show the whole page again, for something outside the text. */
  leave(): void;
  dispose(): void;
}

/**
 * Focus mode leaves the chapter title, the text and the save status: the
 * page marks itself `data-focus="on"` and its styles hide the rest. The
 * button stays beside the chapter title as the way out, and the shortcut
 * works anywhere on the page. It waits while the text is not shown (a
 * failed editor, Citations, a book with no chapters), so the whole page
 * and its recovery stay in reach then.
 */
export function mountFocusMode(
  root: HTMLElement,
  button: HTMLButtonElement,
  choices: ViewChoicesState,
  usable: () => boolean,
  mac = applePlatform,
): FocusMode {
  const keys = describeKeys(FOCUS_KEYS, mac);
  button.setAttribute("aria-keyshortcuts", keys.aria);
  const render = () => {
    button.hidden = !usable();
    const on = choices.get().focus && !button.hidden;
    if (on) root.dataset.focus = "on";
    else delete root.dataset.focus;
    const label = choices.get().focus ? "Leave focus mode" : "Focus mode";
    if (button.textContent !== label) button.textContent = label;
    button.title = `${label} (${keys.text})`;
  };
  const toggle = () => choices.set({ focus: !choices.get().focus });
  const onKey = (event: KeyboardEvent) => {
    if (event.defaultPrevented || !isFocusShortcut(event, mac)) return;
    // An open dialog keeps the page beneath it as it is.
    if (root.querySelector("dialog[open]") || !usable()) return;
    event.preventDefault();
    toggle();
  };
  button.addEventListener("click", toggle);
  const page = root.ownerDocument;
  page.addEventListener("keydown", onKey);
  const unsubscribe = choices.subscribe(render);
  render();
  return {
    render,
    leave: () => choices.set({ focus: false }),
    dispose() {
      page.removeEventListener("keydown", onKey);
      unsubscribe();
      delete root.dataset.focus;
    },
  };
}
