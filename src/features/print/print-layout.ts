import { z } from "zod";

/** PDF user-space units per inch. */
export const POINTS_PER_INCH = 72;
const MM = POINTS_PER_INCH / 25.4;

/**
 * Book trim sizes, in points. A fixed list keeps every page geometry valid:
 * the widest margins still leave a usable text block on the smallest page.
 */
export const trimSizes = {
  "5x8": { label: "5 × 8 in", width: 360, height: 576 },
  "5.25x8": { label: "5.25 × 8 in", width: 378, height: 576 },
  "5.5x8.5": { label: "5.5 × 8.5 in", width: 396, height: 612 },
  "6x9": { label: "6 × 9 in", width: 432, height: 648 },
  a5: {
    label: "A5 (148 × 210 mm)",
    width: Math.round(148 * MM * 100) / 100,
    height: Math.round(210 * MM * 100) / 100,
  },
  letter: { label: "US Letter (8.5 × 11 in)", width: 612, height: 792 },
} as const;
export type TrimSize = keyof typeof trimSizes;
const trimIds = Object.keys(trimSizes) as [TrimSize, ...TrimSize[]];

export const printFontLabels = { serif: "Noto Serif", sans: "Noto Sans" };
export type PrintFont = keyof typeof printFontLabels;

const percent = z.number().int().min(20).max(100);

/**
 * Optional pages printed before the first chapter. Each is chosen on its own;
 * both are generated from the book's title and chapters, never stored text.
 */
export const frontMatterSchema = z.strictObject({
  titlePage: z.boolean(),
  contents: z.boolean(),
});
export type FrontMatter = z.infer<typeof frontMatterSchema>;
export const noFrontMatter = (): FrontMatter => ({
  titlePage: false,
  contents: false,
});

/**
 * The print layout: the physical presentation of the manuscript. It is
 * separate from writing and reading settings and never changes manuscript
 * text; any change only produces a different PDF.
 */
export const printLayoutSchema = z.strictObject({
  trim: z.enum(trimIds),
  font: z.enum(["serif", "sans"]),
  /** Body text size in points. */
  fontSize: z.number().min(9).max(14),
  /** Leading as a multiple of the text size. */
  lineHeight: z.number().min(1).max(2),
  /** Top and bottom margins in inches. */
  marginVertical: z.number().min(0.5).max(1.5),
  /** Left and right margins in inches. */
  marginHorizontal: z.number().min(0.5).max(1.5),
  /** First-line paragraph indent in ems. */
  indent: z.number().min(0).max(3),
  /** Space after each paragraph in ems. */
  paragraphSpacing: z.number().min(0).max(2),
  /** Small and medium pictures as a percentage of the text width. */
  pictureWidths: z
    .strictObject({ small: percent, medium: percent })
    .refine(
      (widths) => widths.small <= widths.medium,
      "Small pictures cannot be wider than medium ones.",
    ),
  /**
   * Layouts stored before front matter was offered have no flags; they read
   * as printing none, which is what they printed.
   */
  frontMatter: frontMatterSchema.default(noFrontMatter),
});
export type PrintLayout = z.infer<typeof printLayoutSchema>;

/**
 * The plan's recommended layout: 6 × 9 in, an 11 pt bundled serif, 1.35
 * leading and 0.75 in margins. Paragraphs use a conventional book indent
 * with no extra spacing (the plan left both adjustable).
 */
export const defaultPrintLayout: PrintLayout = {
  trim: "6x9",
  font: "serif",
  fontSize: 11,
  lineHeight: 1.35,
  marginVertical: 0.75,
  marginHorizontal: 0.75,
  indent: 1.5,
  paragraphSpacing: 0,
  pictureWidths: { small: 35, medium: 65 },
  frontMatter: noFrontMatter(),
};
export const copyPrintLayout = (layout: PrintLayout): PrintLayout => ({
  ...layout,
  pictureWidths: { ...layout.pictureWidths },
  frontMatter: { ...layout.frontMatter },
});

/** The page number sits in the bottom margin in a box of fixed height. */
export const FOOTER_HEIGHT = 14;
export const FOOTER_SIZE = 9;
/** Caption lines that must fit below the tallest picture on a page. */
const CAPTION_RESERVE_LINES = 3;
/** Pictures never take more of the text block's height than this. */
const MAX_PICTURE_SHARE = 0.8;

/** Footnote and source entries: text size and leading, as in most books. */
const NOTE_SCALE = 0.8;
const MIN_NOTE_SIZE = 7;
export const NOTE_LINE_HEIGHT = 1.25;
/** Entries share the text block's foot, up to this much of its height. */
const MAX_NOTE_SHARE = 0.5;
/** The rule above the entries: its thickness and share of the text width. */
export const NOTE_RULE = { thickness: 0.5, share: 0.3 };

/**
 * The entries at a page's foot, in points: each entry line has a fixed
 * height, so the space a set of lines needs is known before rendering.
 */
export interface NoteGeometry {
  size: number;
  line: number;
  /** Space above the rule, the rule, and space below it. */
  separator: { above: number; below: number; height: number };
  /** Space between two entries. */
  gap: number;
  /** The most of a page with text that entries normally take. */
  maxArea: number;
  /** One body line, for estimating where a marker's line ends. */
  bodyLine: number;
}

export interface PrintGeometry {
  page: { width: number; height: number };
  margin: { vertical: number; horizontal: number };
  text: { width: number; height: number };
  footer: { top: number; height: number };
  captionSize: number;
  maxPictureHeight: number;
  note: NoteGeometry;
}

function noteGeometry(layout: PrintLayout, textHeight: number): NoteGeometry {
  const size = Math.max(
    MIN_NOTE_SIZE,
    Math.round(layout.fontSize * NOTE_SCALE * 10) / 10,
  );
  const above = layout.fontSize * 0.75;
  const below = size * 0.4;
  return {
    size,
    line: size * NOTE_LINE_HEIGHT,
    separator: {
      above,
      below,
      height: above + NOTE_RULE.thickness + below,
    },
    gap: size * 0.25,
    maxArea: textHeight * MAX_NOTE_SHARE,
    bodyLine: layout.fontSize * layout.lineHeight,
  };
}

export function printGeometry(layout: PrintLayout): PrintGeometry {
  const { width, height } = trimSizes[layout.trim];
  const vertical = layout.marginVertical * POINTS_PER_INCH;
  const horizontal = layout.marginHorizontal * POINTS_PER_INCH;
  const text = { width: width - 2 * horizontal, height: height - 2 * vertical };
  const captionSize = Math.max(8, layout.fontSize - 2);
  const captionLine = captionSize * layout.lineHeight;
  return {
    page: { width, height },
    margin: { vertical, horizontal },
    text,
    footer: {
      top: height - vertical / 2 - FOOTER_HEIGHT / 2,
      height: FOOTER_HEIGHT,
    },
    captionSize,
    maxPictureHeight: Math.min(
      text.height - CAPTION_RESERVE_LINES * captionLine,
      text.height * MAX_PICTURE_SHARE,
    ),
    note: noteGeometry(layout, text.height),
  };
}

/** A picture's printed size: its width choice, never distorted or clipped. */
export function pictureSize(
  layout: PrintLayout,
  choice: "small" | "medium" | "full",
  source: { width: number; height: number },
): { width: number; height: number } {
  const geometry = printGeometry(layout);
  const share = choice === "full" ? 100 : layout.pictureWidths[choice];
  const scale = Math.min(
    (geometry.text.width * share) / 100 / source.width,
    geometry.maxPictureHeight / source.height,
  );
  return { width: source.width * scale, height: source.height * scale };
}

/** Validate stored layout; anything unreadable is replaced by defaults. */
export type OpenedPrintLayout =
  | { kind: "stored" | "default"; layout: PrintLayout }
  | { kind: "unreadable"; layout: PrintLayout };
export function openPrintLayout(raw: unknown): OpenedPrintLayout {
  if (raw === undefined || raw === null)
    return { kind: "default", layout: copyPrintLayout(defaultPrintLayout) };
  const parsed = printLayoutSchema.safeParse(raw);
  return parsed.success
    ? { kind: "stored", layout: parsed.data }
    : { kind: "unreadable", layout: copyPrintLayout(defaultPrintLayout) };
}

/**
 * Print layout lives outside the book snapshot, keyed by book ID, so any
 * tab can change it without editing control or a book revision.
 */
export interface PrintLayoutStore {
  /** The stored, still unvalidated, layout for a book; undefined if none. */
  load(bookId: string): Promise<unknown>;
  save(bookId: string, layout: PrintLayout): Promise<void>;
}
