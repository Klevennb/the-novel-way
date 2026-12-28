/**
 * A round's closing date. The sharing service's clock decides when a round
 * closes; these pure rules are shared by the service and the app, so both
 * describe the same effective state. Timestamps are UTC ISO strings in the
 * fixed `toISOString` form, so they compare correctly as text.
 */

/** The fields that decide whether a round is open at a moment. */
export interface RoundTimes {
  state: string;
  closesAt: string | null;
  closedAt: string | null;
}

/** Whether an open round's deadline has been reached at `now`. */
export const deadlineReached = (closesAt: string | null, now: string) =>
  closesAt !== null && closesAt <= now;

/**
 * The round as it stands at `now`: an open round whose deadline has been
 * reached is closed, at its deadline, whether or not anyone was online.
 */
export function roundAt<T extends RoundTimes>(round: T, now: string): T {
  if (round.state !== "open" || !deadlineReached(round.closesAt, now))
    return round;
  return { ...round, state: "closed", closedAt: round.closesAt };
}

/** One UTC form for every stored and compared timestamp. */
export const normalTimestamp = (iso: string) => new Date(iso).toISOString();

/** The viewer's IANA time zone, such as `America/Chicago`. */
export const localTimeZone = () =>
  Intl.DateTimeFormat().resolvedOptions().timeZone;

/**
 * A deadline as a reader of the page would see it, in their own time zone
 * unless another is given, with the zone's abbreviation or offset.
 */
export function deadlineText(iso: string, timeZone?: string): string {
  return new Intl.DateTimeFormat("en", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
    timeZone,
  }).format(new Date(iso));
}

const LOCAL_INPUT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

/**
 * A `datetime-local` value, read in this browser's time zone, as UTC. A
 * time that a clock change skips is moved forward, as the browser does;
 * the author sees the result before confirming. Anything else is undefined.
 */
export function fromLocalInput(value: string): string | undefined {
  const parts = LOCAL_INPUT.exec(value);
  if (!parts) return undefined;
  // The pattern matched, so all five numbers are present.
  const [year = 0, month = 0, day = 0, hour = 0, minute = 0] = parts
    .slice(1)
    .map(Number);
  const date = new Date(year, month - 1, day, hour, minute);
  if (date.getMonth() !== month - 1 || date.getDate() !== day) return undefined;
  return date.toISOString();
}

const two = (value: number) => String(value).padStart(2, "0");

/** A UTC timestamp as a `datetime-local` value in this browser's time zone. */
export function toLocalInput(iso: string): string {
  const date = new Date(iso);
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}T${two(date.getHours())}:${two(date.getMinutes())}`;
}
