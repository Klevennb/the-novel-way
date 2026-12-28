import {
  deadlineReached,
  deadlineText,
  fromLocalInput,
  localTimeZone,
} from "./round-deadline";

/** Closing rules both the author and readers are told, with or without a date. */
export const MANUAL_CLOSURE =
  "Closing the round yourself also ends all reader access, at any time, with or without a closing date.";

/** The deadline in this browser's time zone, naming the zone. */
export const deadlineInZone = (closesAt: string) =>
  `${deadlineText(closesAt)} (${localTimeZone()})`;

/** What a deadline, or its absence, means for readers. */
export function closingDescription(closesAt: string | null): string {
  if (!closesAt)
    return `No closing date. The round stays open until you close it. ${MANUAL_CLOSURE}`;
  return `${deadlineInZone(closesAt)}. Readers lose all access then, including withdrawing feedback. You can extend the date, close the round earlier or reopen it.`;
}

/** The help shown beside every closing-date field. */
export const deadlineHelp = () =>
  `Optional. Times are in your time zone, ${localTimeZone()}; readers see the deadline in their own. Leave it empty to keep the round open until you close it. ${MANUAL_CLOSURE}`;

export type DeadlineInput =
  { ok: true; closesAt: string | null } | { ok: false; problem: string };

/** A `datetime-local` value as a deadline, which must be after `now`. */
export function readDeadline(value: string, now = new Date()): DeadlineInput {
  if (!value) return { ok: true, closesAt: null };
  const closesAt = fromLocalInput(value);
  if (!closesAt)
    return {
      ok: false,
      problem: "Enter a complete date and time, or clear the field.",
    };
  if (deadlineReached(closesAt, now.toISOString()))
    return { ok: false, problem: "Choose a closing date in the future." };
  return { ok: true, closesAt };
}

/** A closing-date input with its help and error text. */
export interface DeadlineField {
  read(): DeadlineInput;
  /** Show a problem beside the field, or clear it with undefined. */
  problem(text: string | undefined): void;
  clear(): void;
}

export function deadlineField(
  input: HTMLInputElement,
  help: HTMLElement,
  error: HTMLElement,
): DeadlineField {
  help.textContent = deadlineHelp();
  const problem = (text: string | undefined) => {
    error.textContent = text ?? "";
    error.hidden = !text;
    input.setAttribute("aria-invalid", String(!!text));
  };
  return {
    read() {
      const read = readDeadline(input.value);
      problem(read.ok ? undefined : read.problem);
      return read;
    },
    problem,
    clear() {
      input.value = "";
      problem(undefined);
    },
  };
}
