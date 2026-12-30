import { toLocalInput } from "./round-deadline";
import {
  closingDescription,
  deadlineField,
  deadlineInZone,
} from "./round-deadline-field";
import type {
  DeadlineChange,
  ReopenRequest,
  SharedRound,
} from "./sharing-contract";
import type { Answer } from "./sharing-ports";
import { problemMessages } from "./sharing-markup";

export interface SchedulePorts {
  changeDeadline(
    roundId: string,
    change: DeadlineChange,
  ): Promise<Answer<SharedRound>>;
  reopen(roundId: string, request: ReopenRequest): Promise<Answer<SharedRound>>;
  /** Re-read the book's rounds from the service. */
  changed(): Promise<void>;
}
/** Tell the author how it went, on the dashboard. */
export type ScheduleReport = (text: string, problem: boolean) => void;

const REOPEN_NOTE =
  "Reopening restores access for the readers you invited, with the same links. The published copy, invitations and the round's history are kept.";
const FAILED =
  "Sharing access couldn't be read in this browser, so nothing was changed. Reload the page to try again.";

/** Problems the author can fix in the dialog; anything else ends it. */
const STAY_OPEN = new Set([
  "deadline-passed",
  "unavailable",
  "invalid-request",
]);

function success(round: SharedRound, reopening: boolean) {
  const closing = round.closesAt
    ? `It closes ${deadlineInZone(round.closesAt)}.`
    : "It has no closing date.";
  return reopening
    ? `“${round.name}” is open again. ${closing}`
    : `“${round.name}” is still open. ${closing}`;
}

/**
 * Change an open round's deadline or reopen a closed one. The request
 * carries what the author saw, so a change made meanwhile elsewhere is
 * reported rather than overwritten, and the round keeps its prior state.
 */
export function showSchedule(
  section: HTMLElement,
  round: SharedRound,
  ports: SchedulePorts,
  report: ScheduleReport,
) {
  const reopening = round.state === "closed";
  const dialog = document.createElement("dialog");
  dialog.className = "round-invitation";
  dialog.setAttribute("aria-labelledby", "schedule-title");
  dialog.innerHTML = `<h2 id="schedule-title"></h2>
    <p id="schedule-current"></p>
    <form novalidate>
      <p class="round-field"><label for="schedule-closes"></label>
      <input id="schedule-closes" type="datetime-local" aria-describedby="schedule-help schedule-error" />
      <span id="schedule-help" class="round-help"></span>
      <span id="schedule-error" class="round-error" hidden></span></p>
      <p role="alert"></p>
      <p class="round-actions"><button type="submit"></button>
      <button type="button" data-close></button></p>
    </form>`;
  const find = <T extends HTMLElement>(selector: string): T => {
    const element = dialog.querySelector<T>(selector);
    if (!element) throw new Error("Schedule control is missing.");
    return element;
  };
  const input = find<HTMLInputElement>("#schedule-closes");
  const submit = find<HTMLButtonElement>("button[type=submit]");
  const close = find<HTMLButtonElement>("[data-close]");
  const alert = find("[role=alert]");
  const field = deadlineField(
    input,
    find("#schedule-help"),
    find("#schedule-error"),
  );
  find("#schedule-title").textContent = reopening
    ? `Reopen “${round.name}”`
    : `Closing date for “${round.name}”`;
  find("#schedule-current").textContent = reopening
    ? REOPEN_NOTE
    : `Now: ${closingDescription(round.closesAt)}`;
  find("label").textContent = reopening ? "New closing date" : "Closing date";
  submit.textContent = reopening ? "Reopen round" : "Save closing date";
  close.textContent = reopening ? "Keep it closed" : "Cancel";
  if (!reopening && round.closesAt) input.value = toLocalInput(round.closesAt);

  const { closedAt } = round;
  async function save(closesAt: string | null) {
    const answer =
      reopening && closedAt
        ? await ports.reopen(round.id, { closesAt, closedAt })
        : await ports.changeDeadline(round.id, {
            closesAt,
            current: round.closesAt,
          });
    if (!dialog.open) return;
    if (!answer.ok && STAY_OPEN.has(answer.error)) {
      alert.textContent = problemMessages[answer.error];
      return;
    }
    dialog.close();
    await ports.changed();
    if (answer.ok) report(success(answer.value, reopening), false);
    else report(problemMessages[answer.error], true);
  }

  dialog.querySelector("form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    const deadline = field.read();
    if (!deadline.ok) return input.focus();
    submit.disabled = input.disabled = close.disabled = true;
    alert.textContent = "";
    void save(deadline.closesAt)
      .catch((error: unknown) => {
        console.error(
          "Changing a round's schedule failed",
          error instanceof Error ? error.name : "Unknown error",
        );
        alert.textContent = FAILED;
      })
      .finally(() => {
        submit.disabled = input.disabled = close.disabled = false;
      });
  });
  input.addEventListener("input", () => field.problem(undefined));
  dialog.addEventListener("cancel", (event) => {
    if (submit.disabled) event.preventDefault();
  });
  close.addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    dialog.remove();
    section
      .querySelector<HTMLElement>(
        `[data-round-id="${CSS.escape(round.id)}"] [data-action=schedule]`,
      )
      ?.focus();
  });
  section.append(dialog);
  dialog.showModal();
  input.focus();
}
