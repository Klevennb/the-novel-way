import {
  defaultPrintLayout,
  type PrintInput,
  type PrintBlock,
} from "../../src/features/print";

/** A tall PNG with known dimensions; its hash is filled in asynchronously. */
function pictureBytes(): Uint8Array<ArrayBuffer> {
  const canvas = document.createElement("canvas");
  canvas.width = 80;
  canvas.height = 800;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is unavailable.");
  context.fillStyle = "#2e654b";
  context.fillRect(0, 0, 80, 800);
  context.fillStyle = "#e9c786";
  context.fillRect(8, 8, 64, 784);
  const encoded = canvas.toDataURL("image/png").split(",")[1] ?? "";
  return Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
}

export async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes));
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

/**
 * An illustrated book of about `wordCount` body words with front matter, a
 * mixed-script heading, a tall picture with a long caption, a long title and
 * a title-only chapter. Phase-0 measurements use the 6 × 9 in layout with
 * paragraph spacing, as originally evaluated.
 */
export async function printFixture(wordCount: number): Promise<PrintInput> {
  const vocabulary =
    "The lantern shone beside the harbour while a quiet traveller listened to the wind and remembered the journey home".split(
      " ",
    );
  const chapters: PrintInput["manuscript"]["chapters"] = [];
  let written = 0;
  for (let index = 0; index < 8; index++) {
    const count = Math.floor(wordCount / 8) + (index < wordCount % 8 ? 1 : 0);
    const blocks: PrintBlock[] = [];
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
        width: "full",
      });
    }
    chapters.push({
      id: `chapter-${index}`,
      title:
        index === 1
          ? "A long chapter title about the returning traveller and the many roads that lead back to the harbour"
          : `Chapter ${index + 1}`,
      blocks,
    });
  }
  chapters.push({ id: "empty-chapter", title: "An empty chapter", blocks: [] });
  const bytes = pictureBytes();
  return {
    manuscript: { title: "The Lantern and the Harbour", chapters },
    pictures: [
      {
        id: "tall",
        mediaType: "image/png",
        width: 80,
        height: 800,
        sha256: await sha256(bytes),
        bytes,
      },
    ],
    layout: {
      ...defaultPrintLayout,
      indent: 0,
      paragraphSpacing: 0.8,
      frontMatter: { titlePage: true, contents: true },
    },
  };
}
