import { orderedChapters, type WritingBook } from "../book";
import { countWords } from "../manuscript/content";
import {
  isReaderMarker,
  readerBook,
  type ReaderChapter,
  type ReaderMarker,
} from "../reader";
import { resolveSelection, type RoundSelection } from "./round-selection";

/** Long enough for a descriptive name; short enough for any list. */
export const ROUND_NAME_MAX_LENGTH = 120;

/**
 * Defaults every new round starts with. Each reader's feedback is private to
 * that reader and the author, and readers scroll chapters without a PDF.
 */
export const ROUND_DEFAULTS = {
  feedback: "private",
  pdf: "disabled",
} as const;

export interface RoundDraft {
  name: string;
  selection: RoundSelection;
}

export interface PreparedChapter extends ReaderChapter {
  /** The shared manuscript count, so it matches writing progress. */
  words: number;
  /** Zero-based place in the whole manuscript, for stable untitled labels. */
  position: number;
}

/**
 * Exactly what readers of the round would receive. It is built only from the
 * reader projection, so notes, placeholders, uncited sources, brainstorming,
 * goals, history, settings and unselected chapters cannot enter it.
 */
export interface PreparedRound {
  name: string;
  title: string;
  chapters: PreparedChapter[];
  /** Stored pictures the chosen chapters show, each once, in reading order. */
  assetIds: string[];
  /** Chosen chapters no longer in the manuscript, which are not shared. */
  absent: number;
  settings: typeof ROUND_DEFAULTS;
}

export interface RoundSummary {
  chapters: number;
  words: number;
  pictures: number;
  /** Pictures a book transfer left out: readers see their captions only. */
  captionsOnly: number;
  footnotes: number;
  sources: number;
}

/** Why a name cannot be used, or undefined when it can. */
export function roundNameProblem(name: string): string | undefined {
  const trimmed = name.trim();
  if (!trimmed) return "Name the round so you can tell it apart from others.";
  if (trimmed.length > ROUND_NAME_MAX_LENGTH)
    return `Use at most ${ROUND_NAME_MAX_LENGTH} characters.`;
  return undefined;
}

/** Every chapter a round could offer, in manuscript order. */
export interface RoundSource {
  title: string;
  chapters: PreparedChapter[];
}

/** Build the reader-facing source once per loaded book; the book is only read. */
export function roundSource(book: WritingBook): RoundSource {
  const reader = readerBook(book);
  const words = new Map(
    orderedChapters(book).map((chapter) => [
      chapter.id,
      countWords(chapter.document),
    ]),
  );
  return {
    title: reader.title,
    chapters: reader.chapters.map((chapter, position) => ({
      ...chapter,
      words: words.get(chapter.id) ?? 0,
      position,
    })),
  };
}

/** Narrow the source to the draft's chapters, keeping manuscript order. */
export function selectRound(
  source: RoundSource,
  draft: RoundDraft,
): PreparedRound {
  const resolved = resolveSelection(
    draft.selection,
    source.chapters.map((chapter) => chapter.id),
  );
  const selected = new Set(resolved.chapterIds);
  const chapters = source.chapters.filter((chapter) =>
    selected.has(chapter.id),
  );
  const assetIds = new Set(
    chapters.flatMap((chapter) =>
      chapter.blocks.flatMap((block) =>
        block.kind === "picture" ? [block.assetId] : [],
      ),
    ),
  );
  return {
    name: draft.name.trim(),
    title: source.title,
    chapters,
    assetIds: [...assetIds],
    absent: resolved.absent,
    settings: ROUND_DEFAULTS,
  };
}

/** Prepare the round locally. The book is only read, never changed. */
export const prepareRound = (
  book: WritingBook,
  draft: RoundDraft,
): PreparedRound => selectRound(roundSource(book), draft);

export function chapterMarkers(chapter: ReaderChapter): ReaderMarker[] {
  return chapter.blocks.flatMap((block) =>
    "runs" in block ? block.runs.filter(isReaderMarker) : [],
  );
}

export function roundSummary(round: PreparedRound): RoundSummary {
  const blocks = round.chapters.flatMap((chapter) => chapter.blocks);
  const markers = round.chapters.flatMap(chapterMarkers);
  const sources = new Set(
    markers.flatMap((marker) =>
      marker.kind === "citation" && marker.citation ? [marker.citation.id] : [],
    ),
  );
  return {
    chapters: round.chapters.length,
    words: round.chapters.reduce((sum, chapter) => sum + chapter.words, 0),
    pictures: blocks.filter((block) => block.kind === "picture").length,
    captionsOnly: blocks.filter((block) => block.kind === "caption").length,
    footnotes: markers.filter((marker) => marker.kind === "footnote").length,
    sources: sources.size,
  };
}
