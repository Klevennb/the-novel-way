import { describe, expect, test } from "vitest";
import {
  createWritingBook,
  type SavedWritingBook,
} from "../../src/features/book";
import {
  RETENTION_POLICY,
  checkpointDue,
  expiredPoints,
  isPinned,
  reasonLabel,
  retentionLabel,
  retentionOf,
  stableJson,
  type RecoveryRecord,
  type RestorePointReason,
} from "../../src/features/recovery";

const START = Date.parse("2026-11-01T12:00:00.000Z");
const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const at = (offset: number) => new Date(START + offset).toISOString();

function saved(
  title = "My book",
  zone = "UTC",
  id = "book-a",
): SavedWritingBook {
  let sequence = 0;
  const book = createWritingBook(zone, {
    id: () => `${id}-${++sequence}`,
    now: () => at(0),
  });
  return { revision: 1, book: { ...book, id, title } };
}
let pointSequence = 0;
function point(
  offset: number,
  reason: RestorePointReason | undefined = "automatic",
  book = saved(),
): RecoveryRecord {
  const id = `00000000-0000-4000-8000-${String(++pointSequence).padStart(12, "0")}`;
  return {
    id,
    createdAt: at(offset),
    saved: book,
    ...(reason ? { reason } : {}),
  };
}

describe("checkpoints", () => {
  test("the first save of a book is always checkpointed", () => {
    expect(checkpointDue([], saved(), at(0))).toBe(true);
  });

  test("checkpoints wait the policy interval and need a changed book", () => {
    const latest = point(0, "automatic", saved("Draft"));
    const interval = RETENTION_POLICY.checkpointMinutes * MINUTE;
    expect(checkpointDue([latest], saved("Changed"), at(interval - 1))).toBe(
      false,
    );
    expect(checkpointDue([latest], saved("Changed"), at(interval))).toBe(true);
    // A quiet period with no change never adds a point.
    expect(checkpointDue([latest], saved("Draft"), at(10 * DAY))).toBe(false);
  });

  test("pinned points and other books do not hold back a checkpoint", () => {
    const pinned = point(0, "pre-restore", saved("Draft"));
    const other = point(0, "automatic", saved("Draft", "UTC", "book-b"));
    expect(checkpointDue([pinned, other], saved("Draft"), at(MINUTE))).toBe(
      true,
    );
  });

  test("stored and parsed copies compare equal whatever their key order", () => {
    expect(stableJson({ b: 1, a: { d: [2, { y: 1, x: 0 }], c: 3 } })).toBe(
      stableJson({ a: { c: 3, d: [2, { x: 0, y: 1 }] }, b: 1 }),
    );
  });
});

describe("retention", () => {
  test("keeps the newest twenty automatic points of a book", () => {
    const points = Array.from({ length: 25 }, (_, index) =>
      point(index * 5 * MINUTE),
    );
    const expired = expiredPoints(points, at(2 * 60 * MINUTE));
    expect(expired.sort()).toEqual(points.slice(0, 5).map((item) => item.id));
    expect(retentionOf(points, at(0)).get(points[24]?.id ?? "")).toEqual({
      kind: "recent",
      rank: 1,
    });
  });

  test("keeps the last point of each of the last thirty days", () => {
    // Three points a day for 40 days, then 20 recent points on the last day.
    const daily = Array.from({ length: 40 }, (_, day) =>
      [1, 2, 3].map((hour) => point(day * DAY + hour * 60 * MINUTE)),
    );
    const recent = Array.from({ length: 20 }, (_, index) =>
      point(40 * DAY + index * MINUTE),
    );
    const now = at(40 * DAY + 30 * MINUTE);
    const retention = retentionOf([...daily.flat(), ...recent], now);
    const kept = daily
      .map((points) => points[2])
      .filter((item) => retention.get(item?.id ?? "")?.kind === "daily");
    // Day 40 holds only recent points, so days 11–39 keep a daily point.
    expect(kept).toHaveLength(29);
    expect(retention.get(daily[10]?.[2]?.id ?? "")).toEqual({
      kind: "expired",
    });
    expect(retention.get(daily[11]?.[2]?.id ?? "")).toEqual({
      kind: "daily",
      date: "2026-11-12",
      keptThrough: "2026-12-11",
    });
    expect(retention.get(daily[11]?.[1]?.id ?? "")).toEqual({
      kind: "expired",
    });
  });

  test("days follow the book's reporting timezone", () => {
    const zone = "Pacific/Auckland";
    const book = saved("Draft", zone);
    // 10:00 and 13:00 UTC fall on different Auckland days (UTC+13).
    const points = [
      point(-120 * MINUTE, "automatic", book),
      point(60 * MINUTE, "automatic", book),
      ...Array.from({ length: 20 }, (_, index) =>
        point(3 * DAY + index * MINUTE, "automatic", book),
      ),
    ];
    const retention = retentionOf(points, at(3 * DAY + 30 * MINUTE));
    expect(retention.get(points[0]?.id ?? "")).toMatchObject({
      kind: "daily",
      date: "2026-11-01",
    });
    expect(retention.get(points[1]?.id ?? "")).toMatchObject({
      kind: "daily",
      date: "2026-11-02",
    });
  });

  test("safety points, including legacy copies, are pinned and never expire", () => {
    // Records from before ticket 26 carry no reason.
    const legacy = point(0);
    Reflect.deleteProperty(legacy, "reason");
    const safety = (
      [
        "pre-restore",
        "pre-replacement",
        "pre-chapter-recovery",
        "pre-migration",
      ] as const
    ).map((reason) => point(0, reason));
    const automatic = Array.from({ length: 21 }, (_, index) =>
      point(index * MINUTE),
    );
    const all = [legacy, ...safety, ...automatic];
    const expired = expiredPoints(all, at(400 * DAY));
    expect(expired).toEqual([automatic[0]?.id]);
    for (const record of [legacy, ...safety]) {
      expect(isPinned(record)).toBe(true);
      expect(retentionOf(all, at(400 * DAY)).get(record.id)).toEqual({
        kind: "pinned",
      });
    }
  });

  test("each book's history is retained independently", () => {
    const other = saved("Earlier book", "UTC", "book-b");
    const mine = Array.from({ length: 20 }, (_, index) =>
      point(index * MINUTE),
    );
    const theirs = Array.from({ length: 3 }, (_, index) =>
      point(index * MINUTE, "automatic", other),
    );
    expect(expiredPoints([...mine, ...theirs], at(DAY))).toEqual([]);
  });

  test("labels explain why and how long a point is kept", () => {
    expect(reasonLabel(undefined)).toBe("Safety copy");
    expect(reasonLabel("pre-chapter-recovery")).toMatch(/chapter/);
    expect(retentionLabel({ kind: "pinned" })).toMatch(/until you remove it/);
    expect(retentionLabel({ kind: "recent", rank: 3 })).toMatch(/20 newest/);
    expect(
      retentionLabel({
        kind: "daily",
        date: "2026-11-12",
        keptThrough: "2026-12-11",
      }),
    ).toMatch(/kept through 2026-12-11/);
    expect(retentionLabel({ kind: "expired" })).toMatch(
      /removed automatically/,
    );
  });
});
