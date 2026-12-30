import { mountCover } from "./cover-view";
import type { PictureLibrary } from "../media";
import type { WritingSession } from "./writing-session";
import { orderedChapters } from "./writing-book";
import { mountWritingGoalView } from "./writing-goal-view";
import { mountMarkerStyle } from "./marker-style-view";

export function mountBookDetailsView(
  root: HTMLElement,
  session: WritingSession,
  ports: {
    pictures: PictureLibrary;
    scheduleSave(): void;
    canSwitch(): boolean;
    /** Apply or drop other pending forms before a switch; false refuses it. */
    settle(): boolean;
  },
) {
  root.innerHTML = `<details open><summary>Book details</summary><form><label for="book-title">Book title</label><input id="book-title" required><label for="book-author">Author name (optional)</label><input id="book-author"><button>Save book details</button><p data-pending aria-live="polite"></p><p data-message role="alert"></p></form><div data-cover></div><div data-marker-style></div><div data-goal></div></details><label for="current-chapter">Current chapter</label><select id="current-chapter"></select>`;
  function element<T extends HTMLElement>(selector: string): T {
    const found = root.querySelector<T>(selector);
    if (!found) throw new Error(`Missing book details control: ${selector}`);
    return found;
  }
  const form = element<HTMLFormElement>("form");
  const title = element<HTMLInputElement>("#book-title");
  const author = element<HTMLInputElement>("#book-author");
  const selector = element<HTMLSelectElement>("select");
  const error = element<HTMLElement>("[data-message]");
  const goalView = mountWritingGoalView(
    element("[data-goal]"),
    session,
    ports.scheduleSave,
  );
  const cover = mountCover(
    element("[data-cover]"),
    session,
    ports.pictures,
    ports.scheduleSave,
  );
  const markerStyle = mountMarkerStyle(
    element("[data-marker-style]"),
    session,
    ports.scheduleSave,
  );
  let dirty = false;
  form.addEventListener("input", () => {
    dirty = true;
    render();
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    try {
      if (session.state.access !== "editable" || session.state.conflict) return;
      session.updateMetadata(title.value, author.value);
      dirty = false;
      error.textContent = "";
      render();
      ports.scheduleSave();
    } catch {
      error.textContent =
        "Enter a book title. Your entered details are retained here.";
    }
  });
  selector.addEventListener("change", () => {
    // Settling may re-render this list, so read the choice first.
    const chosen = selector.value;
    if (ports.canSwitch() && ports.settle()) session.selectChapter(chosen);
    render();
  });
  let structureKey = "";
  const render = () => {
    const { book, access, conflict } = session.state;
    if (!dirty) {
      title.value = book.title;
      author.value = book.author;
    }
    title.readOnly = author.readOnly = access !== "editable" || !!conflict;
    element<HTMLButtonElement>("button").disabled = title.readOnly;
    element("[data-pending]").textContent = dirty
      ? "Book details have unsaved changes. Choose Save book details to apply them."
      : "";
    cover.render();
    markerStyle.render();
    goalView.render();
    const key = JSON.stringify([
      orderedChapters(book).map(({ id, title }) => ({ id, title })),
      book.groups,
    ]);
    if (key !== structureKey) {
      structureKey = key;
      selector.replaceChildren();
      let lastGroupId: string | undefined;
      let lastGroup: HTMLOptGroupElement | undefined;
      for (const chapter of orderedChapters(book)) {
        const group = book.groups.find((item) =>
          item.chapterIds.includes(chapter.id),
        );
        let parent: HTMLElement = selector;
        if (group) {
          let element = group.id === lastGroupId ? lastGroup : undefined;
          if (!element) {
            element = document.createElement("optgroup");
            element.label = group.title;
            lastGroup = element;
            lastGroupId = group.id;
            selector.append(element);
          }
          parent = element;
        }
        if (!group) {
          lastGroupId = undefined;
          lastGroup = undefined;
        }
        const option = document.createElement("option");
        option.value = chapter.id;
        option.textContent = chapter.title;
        parent.append(option);
      }
    }
    selector.value = session.hasActiveChapter ? session.activeChapter.id : "";
    selector.disabled = !session.hasActiveChapter || !ports.canSwitch();
  };
  render();
  return {
    render,
    dispose: cover.dispose,
    hasUnsafeWork: () => cover.busy() || dirty || goalView.hasUnsafeWork(),
    recoveryDraft: () =>
      dirty || goalView.hasUnsafeWork()
        ? {
            title: title.value,
            author: author.value,
            goal: goalView.recoveryDraft(),
          }
        : undefined,
  };
}
