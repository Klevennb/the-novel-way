import type { WritingSession } from "./writing-session";
import { setLiveText } from "../../shared/ui/live-text";
import { goalMessage } from "./writing-goal";
import type { ViewChoicesState } from "./view-choices";
import { goalDraft } from "./form-drafts";

/**
 * The goal saves itself like the other page forms. Entries that cannot be
 * saved stay here, in the navigation and recovery guards, until they are
 * fixed or discarded. Removing a goal stays an explicit choice.
 */
export function mountWritingGoalView(
  root: HTMLElement,
  session: WritingSession,
  ports: {
    scheduleSave(): void;
    choices: ViewChoicesState;
    draftChanged(): void;
    /** Open the Book details around this form. */
    open(): void;
  },
) {
  root.innerHTML = `<section id="writing-goal" aria-label="Writing goal"><h3>Writing goal</h3><p data-goal-summary aria-live="polite"></p><p data-goal-range></p><form><label for="writing-goal-target">Goal target words</label><input id="writing-goal-target" type="number" min="1" step="1" required><label for="writing-goal-start">Goal start date</label><input id="writing-goal-start" type="date" required><label for="writing-goal-end">Goal end date</label><input id="writing-goal-end" type="date" required><p data-goal-pending aria-live="polite"></p><button type="button" data-discard hidden>Discard goal changes</button><button type="button" data-recalculate>Recalculate daily target</button><button data-remove type="button">Remove writing goal</button><p data-goal-error role="alert"></p></form><label class="goal-line-choice"><input type="checkbox" data-goal-line aria-describedby="goal-line-hint">Show today’s words above the chapter text</label><p id="goal-line-hint">A quiet line such as “60 words today · 1,607 left today”. Kept on this device only.</p><p>Changes save as you type. The daily suggestion stays steady while you write; changing the goal, or choosing Recalculate daily target, works it out again from your current manuscript. Dates use the book's reporting timezone.</p></section>`;
  const find = <T extends HTMLElement>(selector: string): T => {
    const element = root.querySelector<T>(selector);
    if (!element) throw new Error(`Missing goal control: ${selector}`);
    return element;
  };
  const target = find<HTMLInputElement>("#writing-goal-target");
  const start = find<HTMLInputElement>("#writing-goal-start");
  const end = find<HTMLInputElement>("#writing-goal-end");
  const form = find<HTMLFormElement>("form");
  const discard = find<HTMLButtonElement>("[data-discard]");
  const recalculate = find<HTMLButtonElement>("[data-recalculate]");
  const remove = find<HTMLButtonElement>("[data-remove]");
  const goalLine = find<HTMLInputElement>("[data-goal-line]");
  goalLine.addEventListener("change", () =>
    ports.choices.set({ goalLine: goalLine.checked }),
  );
  // Set only while the entries cannot be saved, with the book they are for.
  let problem: string | undefined;
  let draftBookId: string | undefined;
  const draft = () => ({
    bookId: draftBookId,
    target: target.value,
    start: start.value,
    end: end.value,
  });
  const editable = () =>
    session.state.access === "editable" && !session.state.conflict;
  const stale = () => !!problem && draftBookId !== session.state.book.id;
  const fill = () => {
    const { goal } = session.state.book;
    target.value = goal ? String(goal.target) : "";
    start.value = goal?.start ?? "";
    end.value = goal?.end ?? "";
  };
  const render = () => {
    const { book } = session.state;
    goalLine.checked = ports.choices.get().goalLine;
    const locked = !editable() || stale();
    if (!problem) fill();
    target.readOnly = start.readOnly = end.readOnly = locked;
    discard.hidden = !problem;
    recalculate.hidden = !book.goal || !!problem;
    recalculate.disabled = remove.disabled = locked;
    remove.disabled ||= !book.goal && !problem;
    setLiveText(find("[data-goal-summary]"), goalMessage(session.goalProgress));
    find("[data-goal-range]").textContent = book.goal
      ? `${book.goal.target.toLocaleString("en-US")} words, ${book.goal.start} through ${book.goal.end}.`
      : "";
    setLiveText(
      find("[data-goal-pending]"),
      problem
        ? `${problem} Until then the goal stays as it was${stale() ? " for the previous book" : ""}.`
        : "",
    );
  };
  const failed = (text: string) => {
    find("[data-goal-error]").textContent = text;
  };
  /** Save the goal, or none, and recalculate from the current manuscript. */
  const apply = (goal: Parameters<WritingSession["updateGoal"]>[0]) => {
    try {
      session.updateGoal(goal);
      failed("");
      ports.scheduleSave();
    } catch {
      failed(
        "The goal could not be saved. Your entries are kept here; download a recovery copy before leaving.",
      );
    }
  };
  form.addEventListener("input", () => {
    if (!editable() || stale()) return;
    const result = goalDraft(session.state.book.goal ?? null, draft());
    if (result.kind === "invalid" && !problem)
      draftBookId = session.state.book.id;
    problem = result.kind === "invalid" ? result.problem : undefined;
    if (result.kind === "apply") apply(result.value);
    render();
    ports.draftChanged();
  });
  // Enter in a field has nothing left to submit.
  form.addEventListener("submit", (event) => event.preventDefault());
  const settled = () => {
    problem = draftBookId = undefined;
    render();
    ports.draftChanged();
  };
  discard.addEventListener("click", () => {
    settled();
    target.focus();
  });
  recalculate.addEventListener("click", () => {
    const { goal } = session.state.book;
    if (editable() && goal) apply(goal);
  });
  remove.addEventListener("click", () => {
    if (!editable()) return;
    if (stale()) {
      failed(
        "This goal draft belongs to the previous book. Download a recovery copy before continuing.",
      );
      return;
    }
    apply(null);
    settled();
  });
  render();
  return {
    render,
    hasUnsafeWork: () => !!problem,
    pending: () =>
      problem
        ? {
            name: "Writing goal",
            show: () => {
              ports.open();
              target.focus();
            },
          }
        : undefined,
    recoveryDraft: () => (problem ? draft() : undefined),
  };
}
