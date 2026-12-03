import { Font } from "@react-pdf/renderer";

const sources = import.meta.glob<string>(
  "/node_modules/@fontsource/noto-serif/files/noto-serif-{latin,greek,cyrillic}-{400,700}-{normal,italic}.woff",
  { eager: true, query: "?inline", import: "default" },
);
export const fontFamilies = ["Noto-latin", "Noto-greek", "Noto-cyrillic"];

export async function prepareFonts(): Promise<void> {
  for (const [path, src] of Object.entries(sources)) {
    const match =
      /noto-serif-(latin|greek|cyrillic)-(400|700)-(normal|italic)\.woff$/.exec(
        path,
      );
    if (!match) throw new Error("Unexpected bundled font.");
    Font.register({
      family: `Noto-${match[1]}`,
      src,
      fontWeight: Number(match[2]),
      fontStyle: match[3] === "italic" ? "italic" : "normal",
    });
  }
  await Promise.all(
    fontFamilies.flatMap((fontFamily) =>
      [400, 700].flatMap((fontWeight) =>
        (["normal", "italic"] as const).map((fontStyle) =>
          Font.load({ fontFamily, fontWeight, fontStyle }),
        ),
      ),
    ),
  );
  Font.registerHyphenationCallback((word) => [word]);
}

export function fontRuns(text: string): { text: string; family: string }[] {
  const runs: { text: string; family: string }[] = [];
  for (const character of text) {
    const code = character.codePointAt(0);
    const family = /\s/.test(character)
      ? "Noto-latin"
      : fontFamilies.find(
          (name) =>
            code !== undefined &&
            Font.getFont({ fontFamily: name }).data?.hasGlyphForCodePoint(code),
        );
    if (!family)
      throw new Error(
        `Bundled fonts have no glyph for U+${code?.toString(16).toUpperCase()}; print was stopped to preserve fidelity.`,
      );
    const previous = runs.at(-1);
    if (previous?.family === family) previous.text += character;
    else runs.push({ text: character, family });
  }
  return runs;
}
