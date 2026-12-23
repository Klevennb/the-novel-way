import { describe, expect, test } from "vitest";
import {
  emptyNotePlan,
  MissingMarkerError,
  notePlanSchema,
  planNotes,
  samePlan,
  type MarkerPlace,
  type NotePlan,
  type PlanFacts,
} from "../../src/features/print/note-plan";
import {
  defaultPrintLayout,
  printGeometry,
} from "../../src/features/print/print-layout";

// 6 × 9 in at 11 pt: the text block runs from 54 to 594 points from the
// page's top; entry lines are 11 points and may take up to 270 points.
const geometry = printGeometry(defaultPrintLayout);
const TEXT_TOP = 54;
const at = (page: number, top: number): MarkerPlace => ({ page, x: 100, top });

function facts(
  pages: number,
  notes: Record<string, { place: MarkerPlace; lines: number }>,
): PlanFacts {
  return {
    chapters: [{ id: "c", notes: Object.keys(notes), pages }],
    markers: Object.fromEntries(
      Object.entries(notes).map(([key, note]) => [key, note.place]),
    ),
    lines: Object.fromEntries(
      Object.entries(notes).map(([key, note]) => [key, note.lines]),
    ),
  };
}
const footOf = (plan: NotePlan, page: number) => plan.pages.c?.[String(page)];

describe("placing entries at the foot of their markers' pages", () => {
  test("a short entry joins its marker's page and links back to it", () => {
    const plan = planNotes(
      facts(3, { a: { place: at(2, 200), lines: 2 } }),
      emptyNotePlan(),
      geometry,
    );
    expect(footOf(plan, 2)).toEqual({
      segments: [{ note: "a", from: 0, to: 2 }],
      minHeight: 0,
    });
    expect(plan.anchors).toEqual({ a: at(2, 200) });
    expect(plan.holds).toEqual({});
    expect(plan.extraPages).toEqual({});
    expect(notePlanSchema.parse(plan)).toEqual(plan);
  });

  test("planning again from what the plan printed reproduces it", () => {
    const printed = facts(3, {
      a: { place: at(1, 120), lines: 3 },
      b: { place: at(1, 300), lines: 40 },
      c: { place: at(3, 100), lines: 1 },
    });
    const plan = planNotes(printed, emptyNotePlan(), geometry);
    expect(samePlan(planNotes(printed, plan, geometry), plan)).toBe(true);
    expect(samePlan(plan, emptyNotePlan())).toBe(false);
  });

  test("an entry too long for one foot continues on the next page", () => {
    const plan = planNotes(
      facts(2, { long: { place: at(1, 100), lines: 40 } }),
      emptyNotePlan(),
      geometry,
    );
    // 270 points less the rule (12.27) and a "continued" line leave 22.
    expect(footOf(plan, 1)?.segments).toEqual([
      { note: "long", from: 0, to: 22 },
    ]);
    expect(footOf(plan, 2)?.segments).toEqual([
      { note: "long", from: 22, to: 40 },
    ]);
  });

  test("entries continuing past a chapter's text get pages of their own", () => {
    const plan = planNotes(
      facts(1, { long: { place: at(1, 100), lines: 80 } }),
      emptyNotePlan(),
      geometry,
    );
    // An added page has no text, so its foot may fill the text block
    // (less one line): 44 lines and their notices fit on each.
    expect(plan.extraPages).toEqual({ c: 2 });
    const pages = Object.values(plan.pages.c ?? {});
    const lines = pages.flatMap((foot) => foot.segments);
    expect(lines.map(({ from, to }) => [from, to])).toEqual([
      [0, 22],
      [22, 66],
      [66, 80],
    ]);
  });

  test("each new entry keeps room for its first line", () => {
    const plan = planNotes(
      facts(2, {
        long: { place: at(1, 100), lines: 40 },
        short: { place: at(1, 150), lines: 1 },
      }),
      emptyNotePlan(),
      geometry,
    );
    const segments = footOf(plan, 1)?.segments ?? [];
    expect(segments.map((item) => item.note)).toEqual(["long", "short"]);
    expect(segments[1]).toEqual({ note: "short", from: 0, to: 1 });
    expect(footOf(plan, 2)?.segments[0]?.note).toBe("long");
  });

  test("a marker too low for any of its entry has its line held over", () => {
    const low = facts(1, { a: { place: at(1, 575), lines: 2 } });
    const plan = planNotes(low, emptyNotePlan(), geometry);
    expect(plan.holds).toEqual({ a: { page: 1, height: 594 - 575 + 1 } });
    expect(footOf(plan, 1)).toEqual({ segments: [], minHeight: 20 });
    expect(footOf(plan, 2)?.segments).toEqual([{ note: "a", from: 0, to: 2 }]);
    // The line moved to the head of page 2, so the hold stays and settles.
    const moved = facts(2, { a: { place: at(2, TEXT_TOP), lines: 2 } });
    const next = planNotes(moved, plan, geometry);
    expect(next.holds).toEqual(plan.holds);
    expect(samePlan(planNotes(moved, next, geometry), next)).toBe(true);
    // Once text before it moves, the hold is dropped and replanned.
    const shifted = facts(2, { a: { place: at(2, 300), lines: 2 } });
    expect(planNotes(shifted, next, geometry).holds).toEqual({});
  });

  test("an entry that pushed its own marker on is not tried there again", () => {
    const first = planNotes(
      facts(2, { a: { place: at(1, 540), lines: 2 } }),
      emptyNotePlan(),
      geometry,
    );
    expect(footOf(first, 1)?.segments[0]?.note).toBe("a");
    // The reserved lines pushed the marker's line to page 2 ...
    const pushed = planNotes(
      facts(2, { a: { place: at(2, TEXT_TOP), lines: 2 } }),
      first,
      geometry,
    );
    expect(pushed.pushed).toEqual({ a: 1 });
    expect(footOf(pushed, 2)?.segments[0]?.note).toBe("a");
    // ... and without them it returns: hold its line over instead.
    const back = planNotes(
      facts(2, { a: { place: at(1, 540), lines: 2 } }),
      pushed,
      geometry,
    );
    expect(back.holds.a?.page).toBe(1);
    expect(footOf(back, 2)?.segments[0]?.note).toBe("a");
  });

  test("a marker missing from the PDF stops planning", () => {
    const broken: PlanFacts = {
      chapters: [{ id: "c", notes: ["a"], pages: 1 }],
      markers: {},
      lines: { a: 1 },
    };
    expect(() => planNotes(broken, emptyNotePlan(), geometry)).toThrow(
      MissingMarkerError,
    );
  });
});
