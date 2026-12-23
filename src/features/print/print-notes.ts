import { z } from "zod";
import type { Citation } from "../citations/content";
import { markerLabel, type InlineRun, type MarkerStyle } from "../manuscript";

const id = z.string().min(1);
export const textRunSchema = z.strictObject({
  text: z.string(),
  marks: z.array(z.enum(["bold", "italic"])),
});
export type PrintTextRun = z.infer<typeof textRunSchema>;
/** A marker in the text, naming its chapter's entry. */
export const markerRunSchema = z.strictObject({ marker: id });
export const printRunSchema = z.union([textRunSchema, markerRunSchema]);
export type PrintRun = z.infer<typeof printRunSchema>;

export const isMarkerRun = (
  run: PrintRun,
): run is z.infer<typeof markerRunSchema> => "marker" in run;

/**
 * One marker occurrence's entry, printed at the foot of the page holding
 * it. A repeated citation has one entry per occurrence, each with the
 * source's details, so every marker has an entry on its own page.
 */
export const printNoteSchema = z.strictObject({
  /** The occurrence's identity, unique in its chapter. */
  id,
  /** The position-derived label in the book's style, such as "2" or "†". */
  label: z.string().min(1),
  kind: z.enum(["footnote", "citation"]),
  paragraphs: z.array(z.array(textRunSchema)).min(1),
});
export type PrintNote = z.infer<typeof printNoteSchema>;

/** A reference whose source is no longer among the book's citations. */
export class MissingCitationError extends Error {
  constructor(readonly chapterTitle: string) {
    super(
      `A citation in “${chapterTitle}” refers to a source that is no longer among the book's citations, so no PDF was made. Open that reference in the editor to choose its source or remove it, or restore the citation from a restore point.`,
    );
    this.name = "MissingCitationError";
  }
}

const plain = (text: string): PrintTextRun => ({ text, marks: [] });
/** Joins parts as sentences without doubling their own end punctuation. */
const sentence = (text: string) => (/[.!?]$/.test(text) ? text : `${text}.`);

/**
 * A cited source as one printed paragraph: the title in italics, then its
 * creators, publication, date, other details and web address. Only these
 * reader-facing fields are read.
 */
export function citationParagraph(citation: Citation): PrintTextRun[] {
  const rest = [
    citation.creators,
    citation.publication,
    citation.published,
    citation.details,
  ].filter(Boolean);
  const runs: PrintTextRun[] = [
    { text: sentence(citation.title), marks: ["italic"] },
  ];
  for (const part of rest) runs.push(plain(` ${sentence(part)}`));
  if (citation.url) runs.push(plain(` ${citation.url}`));
  return runs;
}

/** A footnote's text, one paragraph per line the author wrote. */
export const footnoteParagraphs = (body: string): PrintTextRun[][] => {
  const lines = body.split("\n").filter((line) => line.trim());
  return (lines.length ? lines : [" "]).map((line) => [plain(line)]);
};

/** Numbers one chapter's markers in reading order, collecting entries. */
export class ChapterNotes {
  readonly notes: PrintNote[] = [];

  constructor(
    private readonly style: MarkerStyle,
    private readonly citations: ReadonlyMap<string, Citation>,
    private readonly chapterTitle: string,
  ) {}

  /** Text runs for print, with each marker replaced by a reference. */
  runs(items: readonly InlineRun[]): PrintRun[] {
    return items.map((run) => {
      if (!("kind" in run)) return { text: run.text, marks: [...run.marks] };
      const label = markerLabel(this.notes.length + 1, this.style);
      if (run.kind === "footnote")
        this.notes.push({
          id: run.id,
          label,
          kind: "footnote",
          paragraphs: footnoteParagraphs(run.body),
        });
      else {
        const cited = this.citations.get(run.citationId);
        if (!cited) throw new MissingCitationError(this.chapterTitle);
        this.notes.push({
          id: run.id,
          label,
          kind: "citation",
          paragraphs: [citationParagraph(cited)],
        });
      }
      return { marker: run.id };
    });
  }
}
