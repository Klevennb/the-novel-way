import { reportingDate, type SavedWritingBook } from "../book";
import type { RecoveryRecord, RestorePointReason } from "./backup-model";

/** What retention needs to know about a point, without validating its book. */
export interface PointInfo {
  id: string;
  createdAt: string;
  reason?: RestorePointReason;
  saved: { book: { id: string; reportingTimeZone: string } };
}

/**
 * The visible recovery policy. Automatic points form a rolling history:
 * changed book state is checkpointed at most once per interval while saves
 * happen, the newest points are kept, and so is the last point of each
 * recent reporting day. Safety points are never expired automatically.
 */
export const RETENTION_POLICY = {
  checkpointMinutes: 5,
  recentPoints: 20,
  dailyPointDays: 30,
} as const;
const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

export const isPinned = (record: Pick<PointInfo, "reason">) =>
  record.reason !== "automatic";

const newestFirst = (left: PointInfo, right: PointInfo) =>
  right.createdAt.localeCompare(left.createdAt) ||
  right.id.localeCompare(left.id);

function automaticFor<Point extends PointInfo>(
  records: readonly Point[],
  bookId: string,
): Point[] {
  return records
    .filter((record) => !isPinned(record) && record.saved.book.id === bookId)
    .sort(newestFirst);
}

/**
 * True when `saved` should become a new automatic point at `now`: the book
 * changed since its latest automatic point, made at least one interval ago.
 * Without saves no checkpoint is ever asked for, so idle time adds nothing.
 */
export function checkpointDue(
  records: readonly PointInfo[],
  saved: SavedWritingBook,
  now: string,
): boolean {
  const latest = automaticFor(records, saved.book.id)[0];
  if (!latest) return true;
  return (
    Date.parse(now) - Date.parse(latest.createdAt) >=
      RETENTION_POLICY.checkpointMinutes * MINUTE_MS &&
    stableJson(latest.saved.book) !== stableJson(saved.book)
  );
}

/** JSON with object keys sorted, so stored and parsed copies compare equal. */
export function stableJson(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) =>
    item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(
          Object.entries(item).sort(([left], [right]) =>
            left < right ? -1 : left > right ? 1 : 0,
          ),
        )
      : item,
  );
}

/** The calendar date `days` before an ISO calendar date. */
export function daysBefore(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00.000Z`) - days * DAY_MS)
    .toISOString()
    .slice(0, 10);
}
const daysAfter = (date: string, days: number) => daysBefore(date, -days);

export type Retention =
  | { kind: "pinned" }
  | { kind: "recent"; rank: number }
  | { kind: "daily"; date: string; keptThrough: string }
  | { kind: "expired" };

/** Retention of every automatic point of one book, decided together. */
function bookRetention(
  points: readonly PointInfo[],
  now: string,
): Map<string, Retention> {
  const result = new Map<string, Retention>();
  const seenDays = new Set<string>();
  points.forEach((record, index) => {
    const zone = record.saved.book.reportingTimeZone;
    const date = reportingDate(record.createdAt, zone);
    const firstDay = daysBefore(
      reportingDate(now, zone),
      RETENTION_POLICY.dailyPointDays - 1,
    );
    const lastOfDay = !seenDays.has(date);
    seenDays.add(date);
    if (index < RETENTION_POLICY.recentPoints)
      result.set(record.id, { kind: "recent", rank: index + 1 });
    else if (lastOfDay && date >= firstDay)
      result.set(record.id, {
        kind: "daily",
        date,
        keptThrough: daysAfter(date, RETENTION_POLICY.dailyPointDays - 1),
      });
    else result.set(record.id, { kind: "expired" });
  });
  return result;
}

/** How long each record is kept under the policy at `now`. */
export function retentionOf(
  records: readonly PointInfo[],
  now: string,
): Map<string, Retention> {
  const result = new Map<string, Retention>();
  const books = new Set(records.map((record) => record.saved.book.id));
  for (const bookId of books)
    for (const [id, retention] of bookRetention(
      automaticFor(records, bookId),
      now,
    ))
      result.set(id, retention);
  for (const record of records)
    if (isPinned(record)) result.set(record.id, { kind: "pinned" });
  return result;
}

/** Automatic points the policy no longer keeps at `now`. */
export function expiredPoints(
  records: readonly PointInfo[],
  now: string,
): string[] {
  return [...retentionOf(records, now)]
    .filter(([, retention]) => retention.kind === "expired")
    .map(([id]) => id);
}

const REASON_LABELS: Record<RestorePointReason, string> = {
  automatic: "Automatic restore point",
  "pre-restore": "Saved before a restore",
  "pre-replacement": "Saved before starting or importing another book",
  "pre-chapter-recovery": "Saved before recovering a chapter",
  "pre-migration": "Saved before a storage update",
};
export const reasonLabel = (reason: RestorePointReason | undefined) =>
  reason ? REASON_LABELS[reason] : "Safety copy";

export function retentionLabel(retention: Retention | undefined): string {
  switch (retention?.kind) {
    case "recent":
      return `Kept while among the ${RETENTION_POLICY.recentPoints} newest automatic points (number ${retention.rank}).`;
    case "daily":
      return `Last automatic point of ${retention.date}; kept through ${retention.keptThrough}.`;
    case "expired":
      return "Outside the retention policy; it will be removed automatically.";
    default:
      return "Pinned: kept until you remove it.";
  }
}

/** The policy as shown to the author. */
export const retentionRules = [
  `While you write, the book is saved as an automatic restore point at most every ${RETENTION_POLICY.checkpointMinutes} minutes, and only when it changed.`,
  `The ${RETENTION_POLICY.recentPoints} newest automatic points are kept, plus the last point of each day for ${RETENTION_POLICY.dailyPointDays} days. Older automatic points are removed.`,
  "A copy saved before a restore, a book replacement, a chapter recovery or a storage update is pinned until you remove it.",
  "Restore points live in this browser only. Clearing browser data removes them, so keep downloaded full backups too.",
];

export type CheckpointResult =
  /** A new automatic point holds the saved book. */
  | "created"
  /** No point was due: too soon, or nothing changed. */
  | "unchanged"
  /** The history is at its entry limit; remove pinned points to continue. */
  | "full"
  /** There is no readable saved book to checkpoint. */
  | "unavailable";
export type SafetyReason = Exclude<RestorePointReason, "automatic">;

/** Local restore points: a rolling history plus pinned safety points. */
export interface RestorePointStore {
  history(): Promise<RecoveryRecord[]>;
  /** Checkpoint the saved book if due, then expire points outside the policy. */
  checkpoint(now: string): Promise<CheckpointResult>;
  /** Pin the saved book, refusing unless it still equals `expected`. */
  pin(
    expected: SavedWritingBook,
    reason: SafetyReason,
    now: string,
  ): Promise<string>;
  /** Explicitly remove one point the author chose. */
  remove(id: string): Promise<void>;
}
