import { Text, View } from "@react-pdf/renderer";
import { fontRuns } from "./fonts";
import type { PrintLayout } from "./print-layout";
import type { Styles } from "./print-styles";

type Marks = readonly ("bold" | "italic")[];
/**
 * Text split into bundled-font runs. react-pdf reads a paragraph's first-line
 * indent from its first run, and does not inherit it, so `indent` is set on
 * that run.
 */
export function prose(
  runs: readonly { text: string; marks?: Marks }[],
  layout: PrintLayout,
  indent = 0,
) {
  const pieces = runs.flatMap((run) =>
    fontRuns(run.text, layout.font).map((piece) => ({
      ...piece,
      marks: run.marks ?? [],
    })),
  );
  return pieces.map((piece, index) => (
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
  ));
}
export const plain = (text: string, layout: PrintLayout) =>
  prose([{ text }], layout);

export const footer = (styles: Styles) => (
  // Recreate text with explicit typography on every pass; dynamic text that
  // inherits its line height eventually disappears (see ADR 0002).
  <View
    fixed
    style={styles.footer}
    render={({ pageNumber }) => (
      <Text style={styles.footerText}>{String(pageNumber)}</Text>
    )}
  />
);
