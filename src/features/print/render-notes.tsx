import { Link, Text, View } from "@react-pdf/renderer";
import type { ReactNode } from "react";
import { fontMeasure } from "./fonts";
import { noteLines, type Measure, type NoteLine } from "./note-lines";
import type { NotePlan, NoteSegment } from "./note-plan";
import type { PrintManuscript } from "./print-content";
import { markerDestination, noteDestination } from "./print-destinations";
import type { PrintLayout } from "./print-layout";
import type { Styles } from "./print-styles";
import { labelPieces, prose } from "./render-text";

export interface NoteEntry {
  chapterId: string;
  noteId: string;
  label: string;
  lines: NoteLine[];
}
/** Every entry broken into printed lines, by entry key. */
export interface NoteLayout {
  entries: ReadonlyMap<string, NoteEntry>;
  /** The column holding labels, wide enough for the widest. */
  labelWidth: number;
}

export const CONTINUED = "(continued)";
export const CONTINUES = "(continued on the next page)";
const LINK_COLOR = "#1d3a2c";

/**
 * Break every entry into lines at the width beside the label column. The
 * same lines are printed on every pass, so a plan's line ranges always
 * mean the same text.
 */
export function layoutNotes(
  manuscript: PrintManuscript,
  styles: Styles,
  layout: PrintLayout,
  measure: Measure = fontMeasure(layout.font, styles.geometry.note.size),
  measureLabel: Measure = fontMeasure(
    layout.font,
    styles.geometry.note.size,
    true,
  ),
): NoteLayout {
  const notes = manuscript.chapters.flatMap((chapter) =>
    (chapter.notes ?? []).map((note) => ({ chapter, note })),
  );
  const labelWidth =
    Math.max(0, ...notes.map(({ note }) => measureLabel(note.label, []))) +
    styles.geometry.note.size * 0.6;
  const width = styles.geometry.text.width - labelWidth;
  const entries = new Map<string, NoteEntry>();
  for (const { chapter, note } of notes)
    entries.set(noteDestination(chapter.id, note.id), {
      chapterId: chapter.id,
      noteId: note.id,
      label: note.label,
      lines: noteLines(note.paragraphs, width, measure),
    });
  return { entries, labelWidth };
}

/** Printed lines in a segment, counting its continuation lines. */
const segmentLines = (item: NoteSegment, entry: NoteEntry) =>
  item.to -
  item.from +
  (item.from > 0 ? 1 : 0) +
  (item.to < entry.lines.length ? 1 : 0);

function segment(
  item: NoteSegment,
  index: number,
  notes: NoteLayout,
  styles: Styles,
  layout: PrintLayout,
) {
  const entry = notes.entries.get(item.note);
  if (!entry)
    throw new Error("A planned entry is missing, so no PDF was made.");
  const italic = (text: string) => (
    <Text style={styles.noteText}>
      {prose([{ text, marks: ["italic"] }], layout)}
    </Text>
  );
  // Entries are direct page children: react-pdf records a destination at
  // its node's own box, which is only page-relative at the top level.
  return (
    <View
      key={`${item.note}:${item.from}`}
      id={item.from === 0 ? item.note : undefined}
      style={[
        styles.noteEntry,
        { marginTop: index ? styles.geometry.note.gap : 0 },
      ]}
    >
      <Link
        src={`#${markerDestination(entry.chapterId, entry.noteId)}`}
        style={{
          width: notes.labelWidth,
          alignSelf: "flex-start",
          color: LINK_COLOR,
          textDecoration: "none",
        }}
      >
        <Text style={styles.noteText}>
          {labelPieces(entry.label, layout, styles.geometry.note.size)}
        </Text>
      </Link>
      <View style={{ flexGrow: 1, flexShrink: 1 }}>
        {item.from > 0 ? italic(CONTINUED) : null}
        {entry.lines.slice(item.from, item.to).map((line, number) => (
          <Text key={number} style={styles.noteText}>
            {prose(line, layout)}
          </Text>
        ))}
        {item.to < entry.lines.length ? italic(CONTINUES) : null}
      </View>
    </View>
  );
}

/**
 * The places a page's markers link back to. Markers' places come from the
 * previous pass; generation only accepts a PDF whose plan reproduces
 * itself, so they are where the markers printed.
 */
function anchors(
  chapterId: string,
  page: number,
  plan: NotePlan,
  notes: NoteLayout,
) {
  return Object.entries(plan.anchors).flatMap(([key, place]) => {
    const entry = notes.entries.get(key);
    return entry?.chapterId === chapterId && place.page === page
      ? [
          <View
            key={`anchor:${key}`}
            id={markerDestination(entry.chapterId, entry.noteId)}
            style={{
              position: "absolute",
              top: place.top,
              left: place.x,
              width: 1,
              height: 1,
            }}
          />,
        ]
      : [];
  });
}

/**
 * A page's entries under a short rule at the foot of its text, after
 * blank space that pushes them down, and any further blank space a held
 * marker needs. `page` counts within the chapter.
 */
export function noteFoot(
  chapterId: string,
  page: number,
  plan: NotePlan,
  notes: NoteLayout,
  styles: Styles,
  layout: PrintLayout,
): ReactNode[] {
  const foot = plan.pages[chapterId]?.[String(page)];
  const places = anchors(chapterId, page, plan, notes);
  if (!foot) return places;
  const { note } = styles.geometry;
  const entries = foot.segments.map((item) => {
    const entry = notes.entries.get(item.note);
    return entry ? segmentLines(item, entry) : 0;
  });
  const planned = foot.segments.length
    ? note.separator.height +
      entries.reduce((sum, lines) => sum + lines * note.line, 0) +
      (entries.length - 1) * note.gap
    : 0;
  return [
    <View
      key="foot"
      style={{
        marginTop: "auto",
        height: Math.max(0, foot.minHeight - planned),
      }}
    />,
    ...(foot.segments.length
      ? [<View key="rule" style={styles.noteRule} />]
      : []),
    ...foot.segments.map((item, index) =>
      segment(item, index, notes, styles, layout),
    ),
    ...places,
  ];
}
