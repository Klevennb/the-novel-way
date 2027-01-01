import { describe, expect, it } from "vitest";
import {
  chapterDetailsDraft,
  goalDraft,
  metadataDraft,
} from "../../src/features/book/form-drafts";
import {
  pendingFormsText,
  saveStatusLabel,
} from "../../src/features/book/save-bar-view";

const BOOK = { title: "Harbour", author: "Ada" };
const GOAL = { target: 50_000, start: "2026-11-01", end: "2026-11-30" };
const GOAL_ENTRIES = { target: "50000", start: GOAL.start, end: GOAL.end };
const CHAPTER = {
  title: "Landfall",
  status: "Drafting" as const,
  wordTarget: 3000,
};
const CHAPTER_ENTRIES = {
  title: "Landfall",
  status: "Drafting" as const,
  wordTarget: "3000",
};

describe("book details", () => {
  it("applies a changed title or author, trimmed", () => {
    expect(metadataDraft(BOOK, { title: " Tides ", author: "Ada" })).toEqual({
      kind: "apply",
      value: { title: "Tides", author: "Ada" },
    });
  });

  it("treats retyping the stored values as no change", () => {
    expect(metadataDraft(BOOK, { title: "Harbour ", author: " Ada" })).toEqual({
      kind: "unchanged",
    });
  });

  it("keeps an empty title waiting, named", () => {
    expect(metadataDraft(BOOK, { title: "  ", author: "Ada" })).toEqual({
      kind: "invalid",
      problem: "Enter a book title.",
    });
  });
});

describe("writing goal", () => {
  it("applies a complete, changed goal", () => {
    expect(goalDraft(GOAL, { ...GOAL_ENTRIES, target: "60000" })).toEqual({
      kind: "apply",
      value: { ...GOAL, target: 60_000 },
    });
  });

  it("treats the stored goal, or no goal and empty fields, as no change", () => {
    expect(goalDraft(GOAL, GOAL_ENTRIES)).toEqual({ kind: "unchanged" });
    expect(goalDraft(null, { target: "", start: "", end: "" })).toEqual({
      kind: "unchanged",
    });
  });

  it("never removes a goal because its fields were emptied", () => {
    expect(goalDraft(GOAL, { target: "", start: "", end: "" }).kind).toBe(
      "invalid",
    );
  });

  it.each([
    ["0", "Enter a whole number of words above zero."],
    ["1.5", "Enter a whole number of words above zero."],
    ["-3", "Enter a whole number of words above zero."],
    ["99999999999999999", "Enter a whole number of words above zero."],
  ])("refuses the target %s", (target, problem) => {
    expect(goalDraft(GOAL, { ...GOAL_ENTRIES, target })).toEqual({
      kind: "invalid",
      problem,
    });
  });

  it("asks for both dates, in order", () => {
    expect(goalDraft(null, { ...GOAL_ENTRIES, end: "" })).toEqual({
      kind: "invalid",
      problem: "Enter a start date and an end date.",
    });
    expect(
      goalDraft(null, { ...GOAL_ENTRIES, start: GOAL.end, end: GOAL.start }),
    ).toEqual({
      kind: "invalid",
      problem: "The end date must be on or after the start date.",
    });
  });
});

describe("chapter details", () => {
  it("applies changed details, with an empty target as none", () => {
    expect(
      chapterDetailsDraft(CHAPTER, {
        ...CHAPTER_ENTRIES,
        status: "Revising",
        wordTarget: "",
      }),
    ).toEqual({
      kind: "apply",
      value: { title: "Landfall", status: "Revising", wordTarget: null },
    });
  });

  it("treats retyping the stored details as no change", () => {
    expect(
      chapterDetailsDraft(CHAPTER, { ...CHAPTER_ENTRIES, title: "Landfall " }),
    ).toEqual({ kind: "unchanged" });
    expect(
      chapterDetailsDraft(
        { ...CHAPTER, wordTarget: null },
        { ...CHAPTER_ENTRIES, wordTarget: " " },
      ),
    ).toEqual({ kind: "unchanged" });
  });

  it("keeps an empty title or a bad target waiting, named", () => {
    expect(
      chapterDetailsDraft(CHAPTER, { ...CHAPTER_ENTRIES, title: "" }),
    ).toEqual({ kind: "invalid", problem: "Enter a chapter title." });
    expect(
      chapterDetailsDraft(CHAPTER, { ...CHAPTER_ENTRIES, wordTarget: "0" }),
    ).toEqual({
      kind: "invalid",
      problem:
        "Enter a whole word target above zero, or leave the target empty.",
    });
  });
});

describe("the save bar and waiting forms", () => {
  it("names every waiting form", () => {
    expect(pendingFormsText([])).toBe("");
    expect(pendingFormsText(["Book details"])).toBe(
      "Book details not saved yet.",
    );
    expect(
      pendingFormsText(["Book details", "Writing goal", "Chapter details"]),
    ).toBe("Book details, Writing goal and Chapter details not saved yet.");
  });

  it("reports Unsaved, never Saved, while a form waits", () => {
    const quiet = { notesFailed: false, editorUnsaved: false };
    expect(saveStatusLabel("saved", quiet)).toBe("Saved");
    expect(saveStatusLabel("saved", { ...quiet, formsPending: true })).toBe(
      "Unsaved",
    );
    expect(
      saveStatusLabel("saved", {
        notesFailed: true,
        editorUnsaved: false,
        formsPending: true,
      }),
    ).toBe("Save failed");
  });
});
