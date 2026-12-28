import { chapterLabel } from "../reader";
import type { PreparedChapter } from "./prepared-round";
import {
  chapterRange,
  NO_CHAPTERS,
  WHOLE_MANUSCRIPT,
  withChapters,
  withoutChapter,
  type RoundSelection,
} from "./round-selection";

export interface SelectionPorts {
  change(selection: RoundSelection): void;
}
export interface SelectionView {
  /** Show the manuscript's current chapters with the selection marked. */
  render(chapters: readonly PreparedChapter[], selection: RoundSelection): void;
}

const markup = `<legend>Chapters to share</legend>
<p class="round-option"><label><input type="radio" name="round-scope" value="manuscript" /> Whole manuscript</label>
<span class="round-hint">Chapters you add to the book later are included.</span></p>
<p class="round-option"><label><input type="radio" name="round-scope" value="chapters" /> Choose chapters</label>
<span class="round-hint">Chapters you add later are not included. Choices follow each chapter if you reorder them.</span></p>
<div class="round-choices">
  <ul class="round-chapter-list"></ul>
  <p class="round-range">
    <span class="round-range-field"><label for="round-range-from">From</label><select id="round-range-from"></select></span>
    <span class="round-range-field"><label for="round-range-to">To</label><select id="round-range-to"></select></span>
    <button type="button" id="round-add-range">Add these chapters</button>
  </p>
</div>`;

const words = new Intl.NumberFormat("en");
const label = (chapter: PreparedChapter) =>
  `${chapter.position + 1}. ${chapterLabel(chapter.title, chapter.position)}`;

/** Chapter identity and label, enough to tell whether controls must change. */
const signature = (chapters: readonly PreparedChapter[]) =>
  JSON.stringify(
    chapters.map((chapter) => [chapter.id, chapter.title, chapter.words]),
  );

function option(chapter: PreparedChapter) {
  const item = document.createElement("option");
  item.value = chapter.id;
  item.textContent = label(chapter);
  return item;
}

function choice(chapter: PreparedChapter, index: number) {
  const item = document.createElement("li");
  const box = document.createElement("input");
  box.type = "checkbox";
  box.value = chapter.id;
  box.id = `round-choose-${index}`;
  // Wrapping the box in its label makes the whole line its target.
  const text = document.createElement("label");
  text.append(
    box,
    ` ${label(chapter)} (${words.format(chapter.words)} ${chapter.words === 1 ? "word" : "words"})`,
  );
  item.append(text);
  return item;
}

/** Native radios, checkboxes and selects, so every choice works by keyboard. */
export function mountRoundSelection(
  fieldset: HTMLFieldSetElement,
  ports: SelectionPorts,
): SelectionView {
  fieldset.innerHTML = markup;
  const find = <T extends HTMLElement>(selector: string): T => {
    const found = fieldset.querySelector<T>(selector);
    if (!found) throw new Error(`Round control is missing: ${selector}`);
    return found;
  };
  const list = find<HTMLUListElement>(".round-chapter-list");
  const choices = find<HTMLElement>(".round-choices");
  const from = find<HTMLSelectElement>("#round-range-from");
  const to = find<HTMLSelectElement>("#round-range-to");
  let order: string[] = [];
  let shown = "";
  let current: RoundSelection = WHOLE_MANUSCRIPT;
  // Returning to an explicit choice restores it rather than starting over.
  let lastChoice: RoundSelection = NO_CHAPTERS;

  const radios = () =>
    fieldset.querySelectorAll<HTMLInputElement>('input[name="round-scope"]');
  for (const radio of radios())
    radio.addEventListener("change", () => {
      if (!radio.checked) return;
      ports.change(
        radio.value === "manuscript" ? WHOLE_MANUSCRIPT : lastChoice,
      );
    });
  list.addEventListener("change", (event) => {
    const box = event.target;
    if (!(box instanceof HTMLInputElement)) return;
    ports.change(
      box.checked
        ? withChapters(current, [box.value])
        : withoutChapter(current, box.value),
    );
  });
  find<HTMLButtonElement>("#round-add-range").addEventListener("click", () => {
    ports.change(
      withChapters(current, chapterRange(order, from.value, to.value)),
    );
  });

  function rebuild(chapters: readonly PreparedChapter[]) {
    const focused = document.activeElement;
    const focusedId =
      focused instanceof HTMLInputElement && list.contains(focused)
        ? focused.value
        : undefined;
    const kept = [from.value, to.value];
    list.replaceChildren(...chapters.map(choice));
    for (const [index, select] of [from, to].entries()) {
      select.replaceChildren(...chapters.map((chapter) => option(chapter)));
      const previous = kept[index];
      const fallback = index ? chapters.at(-1)?.id : chapters[0]?.id;
      select.value = chapters.some((chapter) => chapter.id === previous)
        ? (previous ?? "")
        : (fallback ?? "");
    }
    if (focusedId)
      list
        .querySelector<HTMLInputElement>(
          `input[value="${CSS.escape(focusedId)}"]`,
        )
        ?.focus();
  }

  return {
    render(chapters, selection) {
      current = selection;
      if (selection.kind === "chapters") lastChoice = selection;
      order = chapters.map((chapter) => chapter.id);
      const next = signature(chapters);
      if (next !== shown) rebuild(chapters);
      shown = next;
      for (const radio of radios())
        radio.checked = radio.value === selection.kind;
      choices.hidden = selection.kind === "manuscript";
      const chosen = new Set(
        selection.kind === "chapters" ? selection.chapterIds : [],
      );
      for (const box of list.querySelectorAll<HTMLInputElement>("input"))
        box.checked = chosen.has(box.value);
    },
  };
}
