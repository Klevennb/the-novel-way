import { Font } from "@react-pdf/renderer";
import type { PrintFont } from "./print-layout";

const sources = import.meta.glob<string>(
  "/node_modules/@fontsource/noto-{serif,sans}/files/noto-{serif,sans}-{latin,greek,cyrillic}-{400,700}-{normal,italic}.woff",
  { eager: true, query: "?inline", import: "default" },
);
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
 * family can draw stops printing rather than silently disappearing.
 */
export function fontRuns(
  text: string,
  font: PrintFont,
): { text: string; family: string }[] {
  const families = fontFamilies(font);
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
