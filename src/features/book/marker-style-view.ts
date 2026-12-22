import { MARKER_SYMBOLS, type MarkerStyle } from "../manuscript/content";
import { bookMarkerStyle } from "./writing-book";
import type { WritingSession } from "./writing-session";

const choices: readonly { style: MarkerStyle; label: string }[] = [
  { style: "numbers", label: "Numbers (1, 2, 3)" },
  { style: "symbols", label: `Symbols (${MARKER_SYMBOLS.join(", ")})` },
];

const announcement: Record<MarkerStyle, string> = {
  numbers: "Markers now use numbers.",
  symbols: "Markers now use symbols.",
};

const isStyle = (value: string): value is MarkerStyle =>
  choices.some((choice) => choice.style === value);

/**
 * Choose how the book labels footnotes and citation references. Radio
 * buttons switch with the arrow keys and apply immediately; labels only
 * change, never the markers, their targets or the prose.
 */
export function mountMarkerStyle(
  root: HTMLElement,
  session: WritingSession,
  scheduleSave: () => void,
) {
  const fieldset = document.createElement("fieldset");
  fieldset.id = "marker-style";
  const legend = document.createElement("legend");
  legend.textContent = "Footnote and citation markers";
  fieldset.append(legend);
  const inputs = choices.map(({ style, label }) => {
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "marker-style";
    input.value = style;
    const wrapper = document.createElement("label");
    wrapper.append(input, ` ${label}`);
    fieldset.append(wrapper);
    return input;
  });
  const status = document.createElement("p");
  status.setAttribute("aria-live", "polite");
  const error = document.createElement("p");
  error.setAttribute("role", "alert");
  root.append(fieldset, status, error);

  fieldset.addEventListener("change", (event) => {
    const value =
      event.target instanceof HTMLInputElement ? event.target.value : "";
    if (!isStyle(value)) return;
    try {
      session.updateMarkerStyle(value);
      error.textContent = "";
      status.textContent = announcement[value];
      scheduleSave();
    } catch (cause) {
      status.textContent = "";
      error.textContent =
        cause instanceof Error ? cause.message : "The style was not changed.";
    }
    render();
  });

  function render() {
    const { book, access, conflict } = session.state;
    const current = bookMarkerStyle(book);
    for (const input of inputs) {
      input.checked = input.value === current;
      input.disabled = access !== "editable" || !!conflict;
    }
  }
  render();
  return { render };
}
