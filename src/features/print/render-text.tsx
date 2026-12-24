import { Link, Text, View } from "@react-pdf/renderer";
import type { ReactNode } from "react";
import { fontRuns } from "./fonts";
import type { PrintLayout } from "./print-layout";
import { noteDestination } from "./print-destinations";
import type { Styles } from "./print-styles";

type Marks = readonly ("bold" | "italic")[];
type Run = { text: string; marks?: Marks } | { marker: string };

/** Raised marker labels are set at this share of the text size. */
const MARKER_SCALE = 0.7;
const MARKER_COLOR = "#1d3a2c";

/** What a chapter's text needs to print its markers. */
export interface MarkerContext {
  chapterId: string;
  /** Each marker's label, by occurrence identity. */
  labels: ReadonlyMap<string, string>;
}

/** A marker label in its fonts, unemphasized, at `size` points. */
export function labelPieces(
  label: string,
  layout: PrintLayout,
  size: number,
  raised = false,
) {
  return fontRuns(label, layout.font, true).map((piece, index) => (
    <Text
      key={index}
      style={{
        fontFamily: piece.family,
        fontWeight: 400,
        fontStyle: "normal",
        fontSize: size,
        ...(raised ? { verticalAlign: "super" as const } : {}),
      }}
    >
      {piece.text}
    </Text>
  ));
}

/**
 * A raised marker label linked to its entry at the foot of the page. It is
 * a separate link run, so the PDF records exactly where it printed.
 */
function marker(
  id: string,
  layout: PrintLayout,
  context: MarkerContext | undefined,
  key: number,
) {
  const label = context?.labels.get(id);
  if (!context || label === undefined)
    throw new Error("A marker has no entry, so no PDF was made.");
  const pieces = labelPieces(
    label,
    layout,
    layout.fontSize * MARKER_SCALE,
    true,
  );
  // react-pdf raises nested text, not a link run, so the label is text.
  return (
    <Link
      key={key}
      src={`#${noteDestination(context.chapterId, id)}`}
      style={{ color: MARKER_COLOR, textDecoration: "none" }}
    >
      <Text>{pieces}</Text>
    </Link>
  );
}

/**
 * Text split into bundled-font runs. react-pdf reads a paragraph's first-line
 * indent from its first run, and does not inherit it, so `indent` is set on
 * that run.
 */
export function prose(
  runs: readonly Run[],
  layout: PrintLayout,
  indent = 0,
  markers?: MarkerContext,
) {
  type Piece =
    { marker: string } | { text: string; family: string; marks: Marks };
  const pieces = runs.flatMap((run): Piece[] =>
    "marker" in run
      ? [run]
      : fontRuns(run.text, layout.font).map((piece) => ({
          ...piece,
          marks: run.marks ?? [],
        })),
  );
  return pieces.map((piece, index) =>
    "marker" in piece ? (
      marker(piece.marker, layout, markers, index)
    ) : (
      <Text
        key={index}
        style={{
          fontFamily: piece.family,
          fontWeight: piece.marks.includes("bold") ? 700 : 400,
          fontStyle: piece.marks.includes("italic") ? "italic" : "normal",
          ...(index === 0 && indent ? { textIndent: indent } : {}),
        }}
      >
        {piece.text}
      </Text>
    ),
  );
}
export const plain = (text: string, layout: PrintLayout) =>
  prose([{ text }], layout);

/**
 * The page template every page uses: content flows where `children` sits,
 * `foot` adds entries below it for the page's number within its `<Page>`
 * (its chapter), and the page number repeats in the
 * bottom margin. Building the number with its page's own value, rather than
 * as dynamic text, keeps it from disappearing during repeated passes (see
 * ADR 0002). The template's own chrome has its space reserved per page.
 */
export const pageTemplate =
  (
    styles: Styles,
    numbered = true,
    foot?: (subPageNumber: number) => ReactNode,
  ) =>
  ({
    pageNumber,
    subPageNumber,
    children,
  }: {
    pageNumber?: number;
    subPageNumber?: number;
    children: ReactNode;
  }) => (
    <>
      {children}
      {foot && subPageNumber !== undefined ? foot(subPageNumber) : null}
      {numbered && pageNumber !== undefined ? (
        <View style={styles.footer}>
          <Text style={styles.footerText}>{String(pageNumber)}</Text>
        </View>
      ) : null}
    </>
  );
