import type { PrintBook } from "../../src/features/print";
import type { Block } from "../../src/features/manuscript";

function picture(): string {
  const canvas = document.createElement("canvas");
  canvas.width = 80;
  canvas.height = 800;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is unavailable.");
  context.fillStyle = "#2e654b";
  context.fillRect(0, 0, 80, 800);
  context.fillStyle = "#e9c786";
  context.fillRect(8, 8, 64, 784);
  return canvas.toDataURL("image/png");
}

export function printFixture(wordCount: number): PrintBook {
  const vocabulary =
    "The lantern shone beside the harbour while a quiet traveller listened to the wind and remembered the journey home".split(
      " ",
    );
  const chapters: PrintBook["chapters"] = [];
  let written = 0;
  for (let index = 0; index < 8; index++) {
    const count = Math.floor(wordCount / 8) + (index < wordCount % 8 ? 1 : 0);
    const blocks: Block[] = [];
    for (let offset = 0; offset < count; offset += 150) {
      const text = Array.from(
        { length: Math.min(150, count - offset) },
        () => vocabulary[written++ % vocabulary.length],
      ).join(" ");
      blocks.push({
        id: `p-${index}-${offset}`,
        kind: "paragraph",
        runs: [{ text, marks: [] }],
      });
    }
    if (index === 0) {
      blocks.unshift({
        id: "mixed",
        kind: "heading",
        level: 2,
        runs: [{ text: "Café Ελληνικά Привет", marks: ["bold", "italic"] }],
      });
      blocks.push({
        id: "tall",
        kind: "picture",
        assetId: "tall",
        caption:
          "A tall picture with a deliberately long caption that must remain inside the printable area without distorting the source image.",
        alt: "A tall gold rectangle with a green frame",
        decorative: false,
        width: "full",
      });
    }
    chapters.push({
      id: `chapter-${index}`,
      title:
        index === 1
          ? "A long chapter title about the returning traveller and the many roads that lead back to the harbour"
          : `Chapter ${index + 1}`,
      document: { version: 1, blocks },
    });
  }
  chapters.push({
    id: "empty-chapter",
    title: "An empty chapter",
    document: { version: 1, blocks: [] },
  });
  return {
    title: "The Lantern and the Harbour",
    chapters,
    assets: [{ id: "tall", data: picture(), width: 80, height: 800 }],
    titlePage: true,
    contents: true,
  };
}
