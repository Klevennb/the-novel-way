import { z } from "zod";
import type { PrintGeometry } from "./print-layout";

/**
 * Where a marker printed: its page, counted within its chapter from 1, and
 * the top left of its link box in points from the page's top left. Pages
 * count within chapters so one chapter growing never disturbs another's
 * plan.
 */
export interface MarkerPlace {
  page: number;
  x: number;
  top: number;
}
/** Lines `from` up to `to` of one entry, which is named by its key. */
export interface NoteSegment {
  note: string;
  from: number;
  to: number;
}
export interface PageNotes {
  segments: NoteSegment[];
  /** Blank space kept at the foot so a marker's line moves to the next page. */
  minHeight: number;
}
/**
 * How entries are laid out, by chapter and page within the chapter. Entry
 * keys are their note destinations, so they are unique across the book.
 */
export interface NotePlan {
  pages: Record<string, Record<string, PageNotes>>;
  /** Each marker's place, where its entry links back to. */
  anchors: Record<string, MarkerPlace>;
  /**
   * Markers that cannot share their page with any of their entry: the foot
   * of `page` is kept clear so the marker's line, and entry, move on.
   */
  holds: Record<string, { page: number; height: number }>;
  /** Pages added after a chapter's text for entries continuing past it. */
  extraPages: Record<string, number>;
  /**
   * Pages where giving an entry its start pushed its own marker to the next
   * page. Should the marker print there again, its line is held over.
   */
  pushed: Record<string, number>;
}
const count = z.number().int().nonnegative();
const place = z.strictObject({
  page: z.number().int().positive(),
  x: z.number(),
  top: z.number(),
});
/** The plan as the worker receives it, checked like the rest of its input. */
export const notePlanSchema = z.strictObject({
  pages: z.record(
    z.string(),
    z.record(
      z.string(),
      z.strictObject({
        segments: z.array(
          z.strictObject({ note: z.string().min(1), from: count, to: count }),
        ),
        minHeight: z.number().nonnegative(),
      }),
    ),
  ),
  anchors: z.record(z.string(), place),
  holds: z.record(
    z.string(),
    z.strictObject({ page: z.number().int().positive(), height: z.number() }),
  ),
  extraPages: z.record(z.string(), count),
  pushed: z.record(z.string(), z.number().int().positive()),
}) satisfies z.ZodType<NotePlan>;

export const emptyNotePlan = (): NotePlan => ({
  pages: {},
  anchors: {},
  holds: {},
  extraPages: {},
  pushed: {},
});
export const samePlan = (a: NotePlan, b: NotePlan): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

export interface PlanChapter {
  id: string;
  /** Entry keys in marker order. */
  notes: string[];
  /** The chapter's pages in the pass, including added ones. */
  pages: number;
}
/** What one finished pass printed, and how many lines each entry needs. */
export interface PlanFacts {
  chapters: PlanChapter[];
  markers: Readonly<Record<string, MarkerPlace>>;
  lines: Readonly<Record<string, number>>;
}

/** A marker that printed nowhere: its link is missing from the PDF. */
export class MissingMarkerError extends Error {
  constructor() {
    super(
      "A footnote or citation marker is missing from the PDF, so no PDF was published. Try again.",
    );
    this.name = "MissingMarkerError";
  }
}

/** Rounding slack for comparing heights in points. */
const EPSILON = 0.01;

interface Pending {
  note: string;
  from: number;
  fresh: boolean;
}
type Fill =
  { ok: true; segments: NoteSegment[]; carry: Pending[] } | { ok: false };

/**
 * Fill one page's foot within `allowed` points: entries continued from the
 * previous page first, then those whose markers are on this page. An entry
 * too long for the space continues on the next page, after one line saying
 * so; each new entry keeps room for at least its first line.
 */
function fill(
  items: readonly Pending[],
  allowed: number,
  lines: PlanFacts["lines"],
  { note }: PrintGeometry,
): Fill {
  let used = note.separator.height;
  const segments: NoteSegment[] = [];
  const carry: Pending[] = [];
  for (const [index, item] of items.entries()) {
    if (carry.length && !item.fresh) {
      carry.push(item);
      continue;
    }
    const total = lines[item.note] ?? 1;
    const freshAfter = items.slice(index + 1).filter((next) => next.fresh);
    const reserve = freshAfter.length * (note.gap + 2 * note.line);
    const gap = segments.length ? note.gap : 0;
    const lead = item.from > 0 ? note.line : 0;
    const room = allowed - used - gap - lead - reserve;
    const remaining = total - item.from;
    if (remaining * note.line <= room + EPSILON) {
      segments.push({ note: item.note, from: item.from, to: total });
      used += gap + lead + remaining * note.line;
      continue;
    }
    const fits = Math.floor((room - note.line + EPSILON) / note.line);
    if (fits >= 1) {
      segments.push({ note: item.note, from: item.from, to: item.from + fits });
      used += gap + lead + (fits + 1) * note.line;
      carry.push({ note: item.note, from: item.from + fits, fresh: false });
    } else if (item.fresh) return { ok: false };
    else carry.push(item);
  }
  return { ok: true, segments, carry };
}

/** The text block's top and bottom, in points from the page's top. */
const textEdges = (geometry: PrintGeometry) => ({
  top: geometry.margin.vertical,
  bottom: geometry.page.height - geometry.margin.vertical,
});
/** How far below a marker's link box its line may still reach. */
const LINE_REACH = 1.2;
/** A held-over line reopens the next page, within this many lines. */
const HEAD_LINES = 3;

/**
 * Holds still doing their job: the marker printed at the head of the next
 * page. Once text before it moves, the hold is dropped and replanned.
 */
function keptHolds(
  facts: PlanFacts,
  previous: NotePlan,
  geometry: PrintGeometry,
): NotePlan["holds"] {
  const kept: NotePlan["holds"] = {};
  const head = textEdges(geometry).top + HEAD_LINES * geometry.note.bodyLine;
  for (const [key, hold] of Object.entries(previous.holds)) {
    const place = facts.markers[key];
    if (place?.page === hold.page + 1 && place.top <= head) kept[key] = hold;
  }
  return kept;
}

/**
 * Remember entries the last plan started on their marker's page whose
 * marker then printed one page later: the entry may have pushed it there.
 */
function pushedMarkers(facts: PlanFacts, previous: NotePlan) {
  const pushed = { ...previous.pushed };
  const pages = Object.values(previous.pages).flatMap((chapter) =>
    Object.entries(chapter),
  );
  for (const [page, notes] of pages)
    for (const segment of notes.segments) {
      const before = previous.anchors[segment.note];
      if (segment.from !== 0 || before?.page !== Number(page)) continue;
      if (facts.markers[segment.note]?.page === before.page + 1)
        pushed[segment.note] = before.page;
    }
  return pushed;
}

/**
 * The plan for the next pass, from where the last pass printed each
 * marker. Applying a plan the pass it came from already used reproduces
 * it, which is how generation knows the entries are settled.
 */
export function planNotes(
  facts: PlanFacts,
  previous: NotePlan,
  geometry: PrintGeometry,
): NotePlan {
  const plan = emptyNotePlan();
  plan.pushed = pushedMarkers(facts, previous);
  const holds = keptHolds(facts, previous, geometry);
  for (const chapter of facts.chapters) {
    for (const key of chapter.notes) {
      const place = facts.markers[key];
      if (!place) throw new MissingMarkerError();
      plan.anchors[key] = place;
    }
    new ChapterPlanner(chapter, facts, previous, holds, plan, geometry).run();
  }
  return plan;
}

/** Places one chapter's entries page by page. */
class ChapterPlanner {
  private readonly fresh = new Map<number, string[]>();
  private contentEnd: number;
  private carry: Pending[] = [];

  constructor(
    private readonly chapter: PlanChapter,
    private readonly facts: PlanFacts,
    previous: NotePlan,
    private readonly holds: NotePlan["holds"],
    private readonly plan: NotePlan,
    private readonly geometry: PrintGeometry,
  ) {
    this.contentEnd = chapter.pages - (previous.extraPages[chapter.id] ?? 0);
    for (const key of chapter.notes) {
      const held = holds[key];
      this.add(held ? held.page + 1 : (facts.markers[key]?.page ?? 0), key);
    }
  }

  private add(page: number, key: string, first = false): void {
    const list = this.fresh.get(page) ?? [];
    this.fresh.set(page, first ? [key, ...list] : [...list, key]);
  }

  /** A marker held over to a page it did not print on starts near its top. */
  private markerTop(key: string, page: number): number {
    const place = this.facts.markers[key];
    return place?.page === page ? place.top : textEdges(this.geometry).top;
  }

  /** Keep the foot of `page` clear so the marker's line moves on. */
  private holdOver(key: string, page: number, keys: string[]): void {
    keys.splice(keys.indexOf(key), 1);
    this.holds[key] = {
      page,
      height: textEdges(this.geometry).bottom - this.markerTop(key, page) + 1,
    };
    this.add(page + 1, key, true);
    this.contentEnd = Math.max(this.contentEnd, page + 1);
  }

  run(): void {
    let lastPage = 1;
    for (let page = 1; page <= this.contentEnd || this.carry.length; page++)
      if (this.placePage(page)) lastPage = page;
    for (const [key, hold] of Object.entries(this.holds))
      if (this.chapter.notes.includes(key)) this.plan.holds[key] = hold;
    if (lastPage > this.contentEnd)
      this.plan.extraPages[this.chapter.id] = lastPage - this.contentEnd;
  }

  /** Plan one page's foot; true when it holds entries or blank space. */
  private placePage(page: number): boolean {
    const { note } = this.geometry;
    const keys = this.fresh.get(page) ?? [];
    // An entry that pushed its marker here before cannot start here.
    for (const key of [...keys])
      if (
        this.plan.pushed[key] === page &&
        this.facts.markers[key]?.page === page
      )
        this.holdOver(key, page, keys);
    const extra = page > this.contentEnd;
    for (;;) {
      const lowest = Math.max(...keys.map((key) => this.markerTop(key, page)));
      const allowed = extra
        ? this.geometry.text.height - note.bodyLine
        : keys.length
          ? Math.min(
              note.maxArea,
              textEdges(this.geometry).bottom -
                (lowest + LINE_REACH * note.bodyLine),
            )
          : note.maxArea;
      const result = fill(
        [
          ...this.carry,
          ...keys.map((key) => ({ note: key, from: 0, fresh: true })),
        ],
        allowed,
        this.facts.lines,
        this.geometry,
      );
      if (result.ok) {
        this.carry = result.carry;
        const minHeight = Math.max(
          0,
          ...Object.values(this.holds)
            .filter((hold) => hold.page === page)
            .map((hold) => hold.height),
        );
        if (!result.segments.length && !minHeight) return false;
        (this.plan.pages[this.chapter.id] ??= {})[page] = {
          segments: result.segments,
          minHeight,
        };
        return true;
      }
      // Not even one line fits below the lowest marker: hold its line over.
      const key = keys.reduce((a, b) =>
        this.markerTop(b, page) > this.markerTop(a, page) ? b : a,
      );
      this.holdOver(key, page, keys);
    }
  }
}
