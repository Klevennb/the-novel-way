import { mountCover } from "./cover-view";
import { setLiveText } from "../../shared/ui/live-text";
import type { PictureLibrary } from "../media";
import type { WritingSession } from "./writing-session";
import { mountWritingGoalView } from "./writing-goal-view";
import { mountMarkerStyle } from "./marker-style-view";
import type { ViewChoicesState } from "./view-choices";
import { metadataDraft } from "./form-drafts";

/** A form whose entries cannot be saved yet, for the save bar to name. */
export interface PendingForm {
  name: string;
  /** Open the form and put focus where the problem is. */
  show(): void;
}

export function mountBookDetailsView(
  root: HTMLElement,
  session: WritingSession,
  ports: {
    pictures: PictureLibrary;
    scheduleSave(): void;
    choices: ViewChoicesState;
    /** A form's entries became saved, pending or discarded. */
    draftChanged(): void;
  },
) {
  root.innerHTML = `<details><summary><h2>Book details</h2></summary><form><label for="book-title">Book title</label><input id="book-title" required><label for="book-author">Author name (optional)</label><input id="book-author"><p data-pending aria-live="polite"></p><button type="button" data-discard hidden>Discard book details</button><p>Changes save as you type.</p></form><div data-cover></div><div data-marker-style></div><div data-goal></div></details>`;
  function element<T extends HTMLElement>(selector: string): T {
    const found = root.querySelector<T>(selector);
    if (!found) throw new Error(`Missing book details control: ${selector}`);
    return found;
  }
  const form = element<HTMLFormElement>("form");
  const title = element<HTMLInputElement>("#book-title");
  const author = element<HTMLInputElement>("#book-author");
  const discard = element<HTMLButtonElement>("[data-discard]");
  const details = element<HTMLDetailsElement>("details");
  // Closed until the author opens it; the choice is kept on this device.
  // A link to the goal (from Writing progress) opens it too.
  details.open =
    ports.choices.get().bookDetails || location.hash === "#writing-goal";
  // Only the author's own opening or closing is remembered, never an open
  // made for them. The summary's click comes before it toggles.
  element("summary").addEventListener("click", () => {
    ports.choices.set({ bookDetails: !details.open });
  });
  const goalView = mountWritingGoalView(element("[data-goal]"), session, {
    scheduleSave: ports.scheduleSave,
    choices: ports.choices,
    draftChanged: ports.draftChanged,
    open: () => (details.open = true),
  });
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
  // Set only while the entries cannot be saved: an empty title.
  let problem: string | undefined;
  const editable = () =>
    session.state.access === "editable" && !session.state.conflict;
  /** Save valid entries at once; keep invalid ones here, named. */
  const settle = () => {
    if (!editable()) return;
    const { book } = session.state;
    const draft = metadataDraft(book, {
      title: title.value,
      author: author.value,
    });
    problem = draft.kind === "invalid" ? draft.problem : undefined;
    if (draft.kind === "apply") {
      session.updateMetadata(draft.value.title, draft.value.author);
      ports.scheduleSave();
    }
    render();
    ports.draftChanged();
  };
  form.addEventListener("input", settle);
  // Enter in a field has nothing left to submit.
  form.addEventListener("submit", (event) => event.preventDefault());
  discard.addEventListener("click", () => {
    problem = undefined;
    const { book } = session.state;
    title.value = book.title;
    author.value = book.author;
    render();
    ports.draftChanged();
    title.focus();
  });
  const render = () => {
    const { book } = session.state;
    // Typed spacing is kept while it saves as the same value.
    if (!problem) {
      if (title.value.trim() !== book.title) title.value = book.title;
      if (author.value.trim() !== book.author) author.value = book.author;
    }
    title.readOnly = author.readOnly = !editable();
    discard.hidden = !problem;
    setLiveText(
      element("[data-pending]"),
      problem ? `${problem} Until then the book keeps “${book.title}”.` : "",
    );
    cover.render();
    markerStyle.render();
    goalView.render();
  };
  render();
  return {
    render,
    dispose: cover.dispose,
    hasUnsafeWork: () => cover.busy() || !!problem || goalView.hasUnsafeWork(),
    /** Book details and the goal, while their entries cannot be saved. */
    pending(): PendingForm[] {
      const forms: PendingForm[] = [];
      if (problem)
        forms.push({
          name: "Book details",
          show: () => {
            details.open = true;
            title.focus();
          },
        });
      const goal = goalView.pending();
      if (goal) forms.push(goal);
      return forms;
    },
    recoveryDraft: () =>
      problem || goalView.hasUnsafeWork()
        ? {
            title: title.value,
            author: author.value,
            goal: goalView.recoveryDraft(),
          }
        : undefined,
  };
}
