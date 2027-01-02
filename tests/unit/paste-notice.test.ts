import { describe, expect, it } from "vitest";
import { pasteNotice } from "../../src/features/book/paste-notice";
import type {
  ManuscriptDocument,
  PasteRemoval,
} from "../../src/features/manuscript";

const document = (...texts: string[]): ManuscriptDocument => ({
  version: 1,
  blocks: texts.map((text, index) => ({
    id: `b${index}`,
    kind: "paragraph",
    runs: text ? [{ text, marks: [] }] : [],
  })),
});
const formatted = (removed: PasteRemoval[], ...texts: string[]) =>
  pasteNotice({ kind: "formatted", document: document(...texts), removed });

describe("the note after a paste", () => {
  it("says nothing when everything was kept", () => {
    expect(formatted([], "Rain")).toBe("");
  });

  it("names what was left out in a fixed order", () => {
    expect(
      formatted(["links", "small-headings", "styling", "lists"], "Rain"),
    ).toBe(
      "Pasted. Left out: fonts and colors, links, list formatting, heading levels below 3.",
    );
    expect(
      formatted(
        ["other", "hidden-text", "tables", "strikethrough", "underlining"],
        "Rain",
      ),
    ).toBe(
      "Pasted. Left out: underlining, strikethrough, table layout, hidden text, other formatting.",
    );
  });

  it("points to the Pictures panel for pictures", () => {
    expect(formatted(["pictures", "links"], "Rain")).toBe(
      "Pasted. Left out: links, pictures. Add pictures from the Pictures panel.",
    );
    expect(formatted(["pictures"], "", " ")).toBe(
      "Pictures can’t be pasted into the text. Add pictures from the Pictures panel.",
    );
  });

  it("stays quiet when nothing was pasted and nothing was left out", () => {
    expect(formatted([], "")).toBe("");
    expect(formatted(["styling"], "")).toBe("");
  });

  it("says when only the plain text could be pasted", () => {
    expect(pasteNotice({ kind: "plain", document: document("Rain") })).toBe(
      "The formatting couldn’t be read, so the text was pasted without it.",
    );
    expect(pasteNotice({ kind: "plain", document: document("") })).toBe(
      "Nothing was pasted: the clipboard’s contents couldn’t be read.",
    );
  });

  it("leaves a decision to its dialog", () => {
    expect(pasteNotice({ kind: "decision", text: "Rain" })).toBe("");
  });
});
