import { Font } from "@react-pdf/renderer";
import type { PrintFont } from "./print-layout";

const sources = import.meta.glob<string>(
  "/node_modules/@fontsource/noto-{serif,sans}/files/noto-{serif,sans}-{latin,greek,cyrillic}-{400,700}-{normal,italic}.woff",
  { eager: true, query: "?inline", import: "default" },
);
/**
 * Liberation Sans, shipped with pdfjs-dist, draws marker symbols the Noto
 * subsets lack (the daggers). It is embedded like the others and used for
 * marker labels only; author text never falls back to it.
 */
const markSources = import.meta.glob<string>(
  "/node_modules/pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf",
  { eager: true, query: "?inline", import: "default" },
);
export const MARK_FAMILY = "marks";
const subsets = ["latin", "greek", "cyrillic"] as const;
const fonts: PrintFont[] = ["serif", "sans"];
/** Registered families for a font, in the order glyphs are looked up. */
export const fontFamilies = (font: PrintFont) =>
  subsets.map((subset) => `${font}-${subset}`);

export async function prepareFonts(): Promise<void> {
  for (const [path, src] of Object.entries(sources)) {
    const match =
      /noto-(serif|sans)-(latin|greek|cyrillic)-(400|700)-(normal|italic)\.woff$/.exec(
        path,
      );
    if (!match) throw new Error("Unexpected bundled font.");
    Font.register({
      family: `${match[1]}-${match[2]}`,
      src,
      fontWeight: Number(match[3]),
      fontStyle: match[4] === "italic" ? "italic" : "normal",
    });
  }
  const [markSource] = Object.values(markSources);
  if (!markSource) throw new Error("The marker font is missing.");
  Font.register({
    family: MARK_FAMILY,
    src: markSource,
    fontWeight: 400,
    fontStyle: "normal",
  });
  await Font.load({ fontFamily: MARK_FAMILY, fontWeight: 400 });
  await Promise.all(
    fonts
      .flatMap(fontFamilies)
      .flatMap((fontFamily) =>
        [400, 700].flatMap((fontWeight) =>
          (["normal", "italic"] as const).map((fontStyle) =>
            Font.load({ fontFamily, fontWeight, fontStyle }),
          ),
        ),
      ),
  );
  Font.registerHyphenationCallback((word) => [word]);
}

/**
 * Split text into runs of one bundled family each. A character no bundled
 * family can draw stops printing rather than silently disappearing. Marker
 * labels (`marks`) may also use the marker font.
 */
export function fontRuns(
  text: string,
  font: PrintFont,
  marks = false,
): { text: string; family: string }[] {
  const families = [...fontFamilies(font), ...(marks ? [MARK_FAMILY] : [])];
  const runs: { text: string; family: string }[] = [];
  for (const character of text) {
    const code = character.codePointAt(0);
    const family = /\s/.test(character)
      ? families[0]
      : families.find(
          (name) =>
            code !== undefined &&
            Font.getFont({ fontFamily: name }).data?.hasGlyphForCodePoint(code),
        );
    if (!family)
      throw new Error(
        `The print fonts cannot draw U+${code?.toString(16).toUpperCase().padStart(4, "0")} (“${character}”), so no PDF was made. Replace that character to print the book.`,
      );
    const previous = runs.at(-1);
    if (previous?.family === family) previous.text += character;
    else runs.push({ text: character, family });
  }
  return runs;
}

/**
 * Widths as react-pdf will print them, from the same bundled fonts and the
 * same per-character family routing, at `size` points.
 */
export function fontMeasure(
  font: PrintFont,
  size: number,
  labels = false,
): (text: string, marks: readonly ("bold" | "italic")[]) => number {
  const cache = new Map<string, number>();
  return (text, marks) => {
    const key = `${marks.join()}|${text}`;
    const known = cache.get(key);
    if (known !== undefined) return known;
    let width = 0;
    for (const piece of fontRuns(text, font, labels)) {
      const mark = piece.family === MARK_FAMILY;
      const data = Font.getFont({
        fontFamily: piece.family,
        fontWeight: !mark && marks.includes("bold") ? 700 : 400,
        fontStyle: !mark && marks.includes("italic") ? "italic" : "normal",
      }).data;
      if (!data) throw new Error("A print font did not load.");
      width += (data.layout(piece.text).advanceWidth * size) / data.unitsPerEm;
    }
    cache.set(key, width);
    return width;
  };
}
