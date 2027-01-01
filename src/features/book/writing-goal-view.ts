import type { WritingSession } from "./writing-session";
import { setLiveText } from "../../shared/ui/live-text";
import { goalMessage } from "./writing-goal";
import type { ViewChoicesState } from "./view-choices";

/** Goal drafts participate in the same navigation and recovery guards as metadata. */
export function mountWritingGoalView(
  root: HTMLElement,
  session: WritingSession,
  scheduleSave: () => void,
  choices: ViewChoicesState,
) {
  root.innerHTML = `<section id="writing-goal" aria-label="Writing goal"><h3>Writing goal</h3><p data-goal-summary aria-live="polite"></p><p data-goal-range></p><form><label for="writing-goal-target">Goal target words</label><input id="writing-goal-target" type="number" min="1" step="1" required><label for="writing-goal-start">Goal start date</label><input id="writing-goal-start" type="date" required><label for="writing-goal-end">Goal end date</label><input id="writing-goal-end" type="date" required><button data-main>Save writing goal</button><button data-remove type="button">Remove writing goal</button><p data-goal-pending aria-live="polite"></p><p data-goal-error role="alert"></p></form><label class="goal-line-choice"><input type="checkbox" data-goal-line aria-describedby="goal-line-hint">Show today’s words above the chapter text</label><p id="goal-line-hint">A quiet line such as “60 words today · 1,607 left today”. Kept on this device only.</p><p>The daily suggestion stays steady while you write. Saving a goal recalculates it using your current manuscript. Dates use the book's reporting timezone.</p></section>`;
  const find = <T extends HTMLElement>(selector: string): T => {
    const element = root.querySelector<T>(selector);
    if (!element) throw new Error(`Missing goal control: ${selector}`);
    return element;
  };
  const target = find<HTMLInputElement>("#writing-goal-target");
  const start = find<HTMLInputElement>("#writing-goal-start");
  const end = find<HTMLInputElement>("#writing-goal-end");
  const form = find<HTMLFormElement>("form");
  const goalLine = find<HTMLInputElement>("[data-goal-line]");
  goalLine.addEventListener("change", () =>
    choices.set({ goalLine: goalLine.checked }),
  );
  let dirty = false;
  let draftBookId: string | undefined;
  const draft = () => ({
    bookId: draftBookId,
    target: target.value,
    start: start.value,
    end: end.value,
  });
  const render = () => {
    const { book, access, conflict } = session.state;
    goalLine.checked = choices.get().goalLine;
    const locked =
      access !== "editable" || !!conflict || (dirty && draftBookId !== book.id);
    if (!dirty) {
      target.value = book.goal ? String(book.goal.target) : "";
      start.value = book.goal?.start ?? "";
      end.value = book.goal?.end ?? "";
    }
    target.readOnly = start.readOnly = end.readOnly = locked;
    form.querySelectorAll("button").forEach((button) => {
      button.disabled = locked;
    });
    find<HTMLButtonElement>("[data-remove]").disabled =
      locked || (!book.goal && !dirty);
    setLiveText(find("[data-goal-summary]"), goalMessage(session.goalProgress));
    find("[data-goal-range]").textContent = book.goal
      ? `${book.goal.target.toLocaleString("en-US")} words, ${book.goal.start} through ${book.goal.end}.`
      : "";
    setLiveText(
      find("[data-goal-pending]"),
      dirty
        ? "Writing goal has unsaved changes. Choose Save writing goal to apply them."
        : "",
    );
  };
  form.addEventListener("input", () => {
    if (!dirty) draftBookId = session.state.book.id;
    dirty = true;
    render();
  });
  function apply(remove: boolean) {
    if (session.state.access !== "editable" || session.state.conflict) return;
    if (dirty && draftBookId !== session.state.book.id) {
      find("[data-goal-error]").textContent =
        "This goal draft belongs to the previous book. Download a recovery copy before continuing.";
      return;
    }
    try {
      session.updateGoal(
        remove
          ? null
          : {
              target: Number(target.value),
              start: start.value,
              end: end.value,
            },
      );
      dirty = false;
      find("[data-goal-error]").textContent = "";
      render();
      scheduleSave();
    } catch {
      find("[data-goal-error]").textContent =
        "Enter a positive whole word target and real calendar dates, with the end on or after the start. Your entered goal is retained here.";
    }
  }
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    apply(false);
  });
  find("[data-remove]").addEventListener("click", () => apply(true));
  render();
  return {
    render,
    hasUnsafeWork: () => dirty,
    recoveryDraft: () => (dirty ? draft() : undefined),
  };
}
