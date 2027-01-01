import { mountCover } from "./cover-view";
import { setLiveText } from "../../shared/ui/live-text";
import type { PictureLibrary } from "../media";
import type { WritingSession } from "./writing-session";
import { mountWritingGoalView } from "./writing-goal-view";
import { mountMarkerStyle } from "./marker-style-view";
import type { ViewChoicesState } from "./view-choices";

export function mountBookDetailsView(
  root: HTMLElement,
  session: WritingSession,
  ports: {
    pictures: PictureLibrary;
    scheduleSave(): void;
    choices: ViewChoicesState;
  },
) {
  root.innerHTML = `<details open><summary>Book details</summary><form><label for="book-title">Book title</label><input id="book-title" required><label for="book-author">Author name (optional)</label><input id="book-author"><button data-main>Save book details</button><p data-pending aria-live="polite"></p><p data-message role="alert"></p></form><div data-cover></div><div data-marker-style></div><div data-goal></div></details>`;
  function element<T extends HTMLElement>(selector: string): T {
    const found = root.querySelector<T>(selector);
    if (!found) throw new Error(`Missing book details control: ${selector}`);
    return found;
  }
  const form = element<HTMLFormElement>("form");
  const title = element<HTMLInputElement>("#book-title");
  const author = element<HTMLInputElement>("#book-author");
  const error = element<HTMLElement>("[data-message]");
  const goalView = mountWritingGoalView(
    element("[data-goal]"),
    session,
    ports.scheduleSave,
    ports.choices,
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
  const render = () => {
    const { book, access, conflict } = session.state;
    if (!dirty) {
      title.value = book.title;
      author.value = book.author;
    }
    title.readOnly = author.readOnly = access !== "editable" || !!conflict;
    element<HTMLButtonElement>("button").disabled = title.readOnly;
    setLiveText(
      element("[data-pending]"),
      dirty
        ? "Book details have unsaved changes. Choose Save book details to apply them."
        : "",
    );
    cover.render();
    markerStyle.render();
    goalView.render();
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
