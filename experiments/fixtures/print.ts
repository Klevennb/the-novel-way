import {
  defaultPrintLayout,
  type PrintInput,
  type PrintBlock,
} from "../../src/features/print";
import type { PrintNote, PrintRun } from "../../src/features/print/print-notes";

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

/** A paragraph of `count` fixture words, offset so paragraphs differ. */
function prose(count: number, offset: number): string {
  const words =
    "Rain moved across the estuary while the archivist copied each ledger by lamplight and the tide turned twice".split(
      " ",
    );
  return Array.from(
    { length: count },
    (_, index) => words[(index + offset) % words.length],
  ).join(" ");
}

const label = (number: number, symbols: boolean) =>
  symbols
    ? (["*", "†", "‡", "§"][(number - 1) % 4] ?? "*").repeat(
        Math.floor((number - 1) / 4) + 1,
      )
    : String(number);

/**
 * Two chapters of prose with footnotes and citation references: a short
 * note, one source cited twice in a row in each of three paragraphs, a note
 * holding
 * a long web address, and optionally one entry longer than half a page.
 * Each chapter numbers its own markers.
 */
export function notesFixture(
  options: { symbols?: boolean; longEntry?: boolean } = {},
): PrintInput {
  const symbols = options.symbols ?? false;
  const source = [
    { text: "Tide tables, revised.", marks: ["italic" as const] },
    {
      text: " Harbour Office. Port Press, 1911. Volume 3, pages 12–19.",
      marks: [],
    },
  ];
  const chapters: PrintInput["manuscript"]["chapters"] = [];
  const kinds: {
    kind: "footnote" | "citation";
    paragraphs: PrintNote["paragraphs"];
  }[] = [
    {
      kind: "footnote",
      paragraphs: [[{ text: "The ledger is now lost.", marks: [] }]],
    },
    { kind: "citation", paragraphs: [source] },
    { kind: "citation", paragraphs: [source] },
    {
      kind: "footnote",
      paragraphs: [
        [
          {
            text: "Copied from https://archive.example.org/harbour/ledgers/1911/volume-three/page-twelve-through-nineteen?format=transcript&lang=en",
            marks: [],
          },
        ],
      ],
    },
    { kind: "citation", paragraphs: [source] },
  ];
  if (options.longEntry)
    kinds.splice(1, 0, {
      kind: "footnote",
      paragraphs: Array.from({ length: 6 }, (_, index) => [
        {
          text: `Long entry part ${index + 1}. ${prose(90, index)}.`,
          marks: [],
        },
      ]),
    });
  for (let chapter = 0; chapter < 2; chapter++) {
    const blocks: PrintBlock[] = [];
    const notes: PrintNote[] = [];
    const list = chapter === 0 ? kinds : kinds.slice(0, 2);
    for (let index = 0; index < 14; index++) {
      const runs: PrintRun[] = [{ text: prose(120, index), marks: [] }];
      const note = list[index % 3 === 1 ? Math.floor(index / 3) : -1];
      if (note) {
        const id = `n-${chapter}-${index}`;
        runs.push({ marker: id });
        notes.push({ id, label: label(notes.length + 1, symbols), ...note });
        // A second reference to the same source, a word later.
        if (note.kind === "citation") {
          const again = `${id}-again`;
          runs.push({ text: " and", marks: [] }, { marker: again });
          notes.push({
            id: again,
            label: label(notes.length + 1, symbols),
            ...note,
          });
        }
        runs.push({ text: ` ${prose(20, index + 3)}.`, marks: [] });
      }
      blocks.push({ id: `p-${chapter}-${index}`, kind: "paragraph", runs });
    }
    chapters.push({
      id: `chapter-${chapter}`,
      title: `Chapter ${chapter + 1}`,
      blocks,
      notes,
    });
  }
  return {
    manuscript: { title: "The Harbour Ledgers", chapters },
    pictures: [],
    layout: {
      ...defaultPrintLayout,
      frontMatter: { titlePage: false, contents: true },
    },
  };
}
