import { describe, expect, test } from "vitest";
import { noteLines, type NoteLine } from "../../src/features/print/note-lines";

/** Every character is one point wide, so widths are easy to read. */
const measure = (value: string) => [...value].length;
const plain = (value: string) => ({ text: value, marks: [] });
const textOf = (line: NoteLine) => line.map((run) => run.text).join("");

describe("entry lines", () => {
  test("fill lines word by word within the width", () => {
    // 20 points less the slack leaves room for 19 characters.
    const lines = noteLines(
      [[plain("The tide turned twice before the boats came in.")]],
      20,
      measure,
    );
    expect(lines.map(textOf)).toEqual([
      "The tide turned",
      "twice before the",
      "boats came in.",
    ]);
    expect(lines.every((line) => measure(textOf(line)) <= 19.4)).toBe(true);
  });

  test("keep every word of every paragraph, in order", () => {
    const paragraphs = [
      [plain("First  paragraph\twith   spacing")],
      [plain("Second")],
    ];
    const lines = noteLines(paragraphs, 12, measure);
    expect(lines.map(textOf).join(" ")).toBe(
      "First paragraph with spacing Second",
    );
    expect(textOf(lines.at(-1) ?? [])).toBe("Second");
  });

  test("break a long web address after its separators, without losing characters", () => {
    const url =
      "https://archive.example.org/harbour/ledgers/1911?format=transcript";
    const lines = noteLines([[plain(`See ${url}`)]], 20, measure);
    expect(lines.map(textOf).join("").replace("See", "See ")).toBe(
      `See ${url}`,
    );
    expect(lines.every((line) => measure(textOf(line)) <= 19.4)).toBe(true);
    // Breaks fall after "/", "." and the like where one is near.
    expect(
      lines.slice(1, -1).every((line) => /[/.?=&_#,-]$/.test(textOf(line))),
    ).toBe(true);
  });

  test("break a word with no separators wherever the line is full", () => {
    const lines = noteLines([[plain("x".repeat(45))]], 20, measure);
    expect(lines.map((line) => textOf(line).length)).toEqual([19, 19, 7]);
  });

  test("keep marks on the words they belong to", () => {
    const lines = noteLines(
      [
        [
          { text: "Tide tables.", marks: ["italic"] },
          plain(" Harbour Office."),
        ],
      ],
      100,
      measure,
    );
    expect(lines).toEqual([
      [
        { text: "Tide tables.", marks: ["italic"] },
        { text: " Harbour Office.", marks: [] },
      ],
    ]);
  });

  test("an empty paragraph still prints one line", () => {
    expect(noteLines([[plain("")]], 20, measure)).toEqual([[plain(" ")]]);
  });
});
