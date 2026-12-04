import { expect, test } from "vitest";
import { countWords } from "../../src/features/manuscript";

test("counts Unicode prose, internal apostrophes and hyphens, and numerals", () => {
  expect(
    countWords({
      version: 1,
      blocks: [
        {
          id: "p",
          kind: "paragraph",
          runs: [
            {
              text: "Don't l’esprit mother-in-law 2026 café e\u0301lan Ελληνικά русский العربية 中文 😀 👩‍💻",
              marks: [],
            },
          ],
        },
      ],
    }),
  ).toBe(10);
});

test("counts semantic text and captions without counting metadata or placeholders", () => {
  expect(
    countWords({
      version: 1,
      blocks: [
        {
          id: "private metadata",
          kind: "heading",
          level: 1,
          runs: [
            { text: "One", marks: ["bold"] },
            { text: "word", marks: [] },
          ],
        },
        {
          id: "q",
          kind: "quotation",
          runs: [{ text: "two words", marks: [] }],
        },
        {
          id: "p",
          kind: "picture",
          assetId: "asset",
          caption: "A picture",
          alt: "private accessibility description",
          decorative: false,
          width: "full",
        },
        { id: "s", kind: "scene-break" },
        {
          id: "missing",
          kind: "picture-placeholder",
          description: "Not manuscript prose",
        },
        { id: "empty", kind: "paragraph", runs: [] },
      ],
    }),
  ).toBe(5);
  expect(countWords({ version: 1, blocks: [] })).toBe(0);
});

test("excludes keycap emoji while counting ordinary numerals", () => {
  expect(
    countWords({
      version: 1,
      blocks: [
        {
          id: "p",
          kind: "paragraph",
          runs: [{ text: "1️⃣ 2⃣ 2026 42", marks: [] }],
        },
      ],
    }),
  ).toBe(2);
});
