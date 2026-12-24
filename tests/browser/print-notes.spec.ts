import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";

interface NotesFacts {
  passes: number;
  key: string;
  totalPages: number;
  chapters: { id: string; start: number; end: number }[];
  pageHeight: number;
  pages: {
    text: string;
    items: { str: string; y: number }[];
    links: { dest: string; top: number; bottom: number }[];
  }[];
  /** Every entry and marker destination: its page and its height on it. */
  destinations: Record<string, { page: number; y: number }>;
  /** Entry keys in order, with the chapter they belong to and their label. */
  notes: { chapterId: string; id: string; label: string }[];
}

/**
 * Generate the footnote fixture's PDF with optional changes and read back
 * each page's text and links and every entry and marker destination.
 */
function notesPdf(
  page: Page,
  options: {
    symbols?: boolean;
    longEntry?: boolean;
    fontSize?: number;
    trim?: "6x9" | "5x8";
  } = {},
): Promise<NotesFacts> {
  return page.evaluate(async (options) => {
    const input = window.experiments.notesFixture(options);
    if (options.fontSize) input.layout.fontSize = options.fontSize;
    if (options.trim) input.layout.trim = options.trim;
    const artifact = await window.experiments.generatePdf(input);
    const reader = await window.experiments.openPdf(artifact.bytes);
    try {
      const { document } = reader;
      const pages = [];
      let pageHeight = 0;
      for (let number = 1; number <= document.numPages; number++) {
        const pdfPage = await document.getPage(number);
        pageHeight = pdfPage.view[3] ?? 0;
        const content = await pdfPage.getTextContent();
        const items = content.items.flatMap((item) =>
          "str" in item && item.str.trim()
            ? [{ str: item.str, y: item.transform[5] as number }]
            : [],
        );
        const annotations = (await pdfPage.getAnnotations()) as {
          subtype?: string;
          dest?: unknown;
          rect: number[];
        }[];
        const links = annotations.flatMap((annotation) =>
          annotation.subtype === "Link" && typeof annotation.dest === "string"
            ? [
                {
                  dest: annotation.dest,
                  top: annotation.rect[3] ?? 0,
                  bottom: annotation.rect[1] ?? 0,
                },
              ]
            : [],
        );
        pages.push({
          text: items.map((item) => item.str).join(" "),
          items,
          links,
        });
        pdfPage.cleanup();
      }
      const notes = input.manuscript.chapters.flatMap((chapter) =>
        (chapter.notes ?? []).map((note) => ({
          chapterId: chapter.id,
          id: note.id,
          label: note.label,
        })),
      );
      const destinations: Record<string, { page: number; y: number }> = {};
      for (const note of notes)
        for (const kind of ["note", "marker"]) {
          const name = `${kind}:${JSON.stringify([note.chapterId, note.id])}`;
          const destination = (await document.getDestination(name)) as
            [{ num: number; gen: number }, unknown, number, number] | null;
          if (destination)
            destinations[name] = {
              page: (await document.getPageIndex(destination[0])) + 1,
              y: destination[3],
            };
        }
      return {
        passes: artifact.passes,
        key: artifact.key,
        totalPages: artifact.totalPages,
        chapters: artifact.chapters,
        pageHeight,
        pages,
        destinations,
        notes,
      };
    } finally {
      await reader.close();
    }
  }, options);
}

const noteName = (note: NotesFacts["notes"][number]) =>
  `note:${JSON.stringify([note.chapterId, note.id])}`;
const markerName = (note: NotesFacts["notes"][number]) =>
  `marker:${JSON.stringify([note.chapterId, note.id])}`;

/** Each marker's link: the page it printed on and its box. */
function markerLinks(facts: NotesFacts) {
  const found = new Map<string, { page: number; top: number }>();
  facts.pages.forEach((pdfPage, index) => {
    for (const link of pdfPage.links)
      if (link.dest.startsWith("note:") && !found.has(link.dest))
        found.set(link.dest, { page: index + 1, top: link.top });
  });
  return found;
}

/**
 * Every entry is on its marker's page and both link to each other: the
 * marker to its entry, the entry's label back to that exact marker.
 */
function expectLinkedBothWays(facts: NotesFacts) {
  const markers = markerLinks(facts);
  for (const note of facts.notes) {
    const marker = markers.get(noteName(note));
    const entry = facts.destinations[noteName(note)];
    const back = facts.destinations[markerName(note)];
    expect(marker, note.id).toBeDefined();
    expect(entry?.page, note.id).toBe(marker?.page);
    expect(back?.page, note.id).toBe(marker?.page);
    // The return destination is the marker's own place on the page.
    expect(Math.abs((back?.y ?? 0) - (marker?.top ?? 0)), note.id).toBeLessThan(
      1,
    );
    const labelLinks = facts.pages[(entry?.page ?? 1) - 1]?.links.filter(
      (link) => link.dest === markerName(note),
    );
    expect(labelLinks?.length, note.id).toBeGreaterThan(0);
    // Following the marker shows the entry from its first line: the entry's
    // destination is no lower than the top of its label.
    const labelTop = Math.max(...(labelLinks ?? []).map((link) => link.top));
    expect(entry?.y ?? 0, note.id).toBeGreaterThanOrEqual(labelTop - 0.5);
  }
}

/** Entries print below their page's text and above its page number. */
function expectFootsClear(facts: NotesFacts, bottomMargin: number) {
  facts.pages.forEach((pdfPage, index) => {
    const number = String(index + 1);
    const footer = pdfPage.items.filter(
      (item) => item.str === number && item.y < bottomMargin,
    );
    expect(footer, `page ${number} number`).toHaveLength(1);
    const above = pdfPage.items.filter((item) => item.y >= bottomMargin - 1);
    expect(above.length + footer.length, `page ${number}`).toBe(
      pdfPage.items.length,
    );
  });
}

test("footnotes and repeated citations print on their markers' pages, linked both ways", async ({
  page,
}) => {
  await page.goto("/experiments.html");
  const facts = await notesPdf(page);
  expect(facts.passes).toBeLessThanOrEqual(8);
  expectLinkedBothWays(facts);
  expectFootsClear(facts, 54);
  const all = facts.pages.map((pdfPage) => pdfPage.text).join("\n");
  // One entry per occurrence: three paragraphs each cite the source twice.
  const citations = facts.notes.filter((note) => note.id.startsWith("n-0-"));
  expect(all.split("Tide tables, revised.").length - 1).toBe(
    6 + 2, // and chapter 2 cites it twice too
  );
  expect(citations.length).toBeGreaterThan(5);
  expect(all).toContain("The ledger is now lost.");
  // Two references to one source a word apart: each has its own entry,
  // and side by side they share a page, which then lists both.
  const markers = markerLinks(facts);
  const again = facts.notes.filter((note) => note.id.endsWith("-again"));
  expect(again.length).toBe(4);
  const shared = again.filter((note) => {
    const first = facts.notes.find((other) => `${other.id}-again` === note.id);
    return (
      first &&
      markers.get(noteName(note))?.page === markers.get(noteName(first))?.page
    );
  });
  expect(shared.length).toBeGreaterThan(0);
  // Each chapter numbers its own markers.
  expect(
    facts.notes
      .filter((note) => note.label === "1")
      .map((note) => note.chapterId),
  ).toEqual(["chapter-0", "chapter-1"]);
  // The long web address is kept whole across its lines.
  expect(all.replace(/\s+/g, "")).toContain(
    "https://archive.example.org/harbour/ledgers/1911/volume-three/page-twelve-through-nineteen?format=transcript&lang=en",
  );
  // Contents page numbers and chapter ranges agree with the pages.
  const contents = facts.pages[0]?.text ?? "";
  for (const chapter of facts.chapters)
    expect(contents).toContain(String(chapter.start));
  expect(facts.chapters.at(-1)?.end).toBe(facts.totalPages);
});

test("symbol markers print in their entries and the text", async ({ page }) => {
  await page.goto("/experiments.html");
  const facts = await notesPdf(page, { symbols: true });
  expectLinkedBothWays(facts);
  const labels = facts.notes.map((note) => note.label);
  expect(labels.slice(0, 5)).toEqual(["*", "†", "‡", "§", "**"]);
  const all = facts.pages.map((pdfPage) => pdfPage.text).join(" ");
  for (const label of ["†", "‡", "§"]) expect(all).toContain(label);
  expect(all).not.toMatch(/\b2 Tide tables/);
});

test("an entry longer than a page's foot continues with notices and loses nothing", async ({
  page,
}) => {
  await page.goto("/experiments.html");
  const facts = await notesPdf(page, { longEntry: true });
  expectLinkedBothWays(facts);
  expectFootsClear(facts, 54);
  const all = facts.pages.map((pdfPage) => pdfPage.text).join("\n");
  for (let part = 1; part <= 6; part++)
    expect(
      all.split(`Long entry part ${part}.`).length - 1,
      `part ${part}`,
    ).toBe(2);
  // Each cut says it continues, and each continuation says where it came from.
  const continues = facts.pages.filter((pdfPage) =>
    pdfPage.text.includes("(continued on the next page)"),
  );
  expect(continues.length).toBeGreaterThan(0);
  facts.pages.forEach((pdfPage, index) => {
    if (!pdfPage.text.includes("(continued on the next page)")) return;
    expect(facts.pages[index + 1]?.text).toContain("(continued)");
  });
  const continuations = all.split("(continued)").length - 1;
  expect(continuations).toBe(continues.length);
});

test("layout changes re-place entries against the new pagination", async ({
  page,
}) => {
  await page.goto("/experiments.html");
  const standard = await notesPdf(page);
  const larger = await notesPdf(page, { fontSize: 14, trim: "5x8" });
  expect(larger.key).not.toBe(standard.key);
  expect(larger.totalPages).toBeGreaterThan(standard.totalPages);
  expectLinkedBothWays(larger);
  // 5 × 8 in keeps its 0.75 in margins.
  expectFootsClear(larger, 54);
});
