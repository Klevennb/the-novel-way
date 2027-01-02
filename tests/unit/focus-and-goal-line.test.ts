import { expect, test } from "vitest";
import {
  createWritingBook,
  goalSummary,
  type WritingBook,
} from "../../src/features/book";
import { editWritingBook } from "../../src/features/book/writing-book";
import {
  goalLineText,
  todaysWords,
} from "../../src/features/book/writing-goal";
import {
  createViewChoices,
  parseViewChoices,
  type ViewChoices,
} from "../../src/features/book/view-choices";
import { isFocusShortcut } from "../../src/features/book/focus-mode";
import { describeKeys } from "../../src/features/manuscript";

const day = (date: string) => `${date}T12:00:00.000Z`;

test("the goal line counts today's words and measures them against the daily target", () => {
  let sequence = 0;
  let now = day("2026-12-09");
  const ports = { id: () => `line-${++sequence}`, now: () => now };
  let book: WritingBook = createWritingBook("UTC", ports);
  book = editWritingBook(book, "one two three four", ports);
  book.goal = { target: 10, start: "2026-12-10", end: "2026-12-12" };
  now = day("2026-12-10");
  expect(todaysWords(book, now)).toEqual({ written: 0, towardTarget: 0 });
  book = editWritingBook(book, "one two three four five six seven", ports);
  expect(todaysWords(book, now)).toEqual({ written: 3, towardTarget: 3 });
  expect(goalSummary(book, now)).toMatchObject({ dailyTarget: 2 });
  expect(goalLineText(goalSummary(book, now), todaysWords(book, now))).toBe(
    "3 words today · today's target reached",
  );
  now = day("2026-12-11");
  expect(goalLineText(goalSummary(book, now), todaysWords(book, now))).toBe(
    "0 words today · 2 left today",
  );
  book = editWritingBook(book, "one two three four five six seven 8", ports);
  expect(goalLineText(goalSummary(book, now), todaysWords(book, now))).toBe(
    "1 word today · 1 left today",
  );
});

test("what is left of a goal saved today counts from the words it was saved with", () => {
  const now = day("2026-12-10");
  const ports = { id: () => crypto.randomUUID(), now: () => now };
  let book: WritingBook = createWritingBook("UTC", ports);
  book = editWritingBook(book, "one two three", ports);
  book.goal = { target: 1_000, start: "2026-12-10", end: "2026-12-10" };
  book.goalBaseline = { date: "2026-12-10", words: 3 };
  book = editWritingBook(book, "one two three four five", ports);
  expect(todaysWords(book, now)).toEqual({ written: 5, towardTarget: 2 });
  expect(goalLineText(goalSummary(book, now), todaysWords(book, now))).toBe(
    "5 words today · 995 left today",
  );
});

test.each([
  [{ kind: "none" } as const, 60, "60 words today"],
  [
    { kind: "upcoming", start: "2027-01-05", remaining: 50_000 } as const,
    0,
    "0 words today · goal begins 2027-01-05",
  ],
  [
    { kind: "complete", remaining: 0 } as const,
    1_250,
    "1,250 words today · goal complete",
  ],
  [
    { kind: "overdue", remaining: 1_607 } as const,
    -4,
    "-4 words today · 1,607 left after the goal's end date",
  ],
  [
    { kind: "active", remaining: 40_000, dailyTarget: 1_667 } as const,
    60,
    "60 words today · 1,607 left today",
  ],
])("the goal line for %j and %d words", (summary, written, text) => {
  expect(goalLineText(summary, { written, towardTarget: written })).toBe(text);
});

const off = {
  focus: false,
  goalLine: false,
  bookDetails: false,
  smartPunctuation: false,
};

test("stored view choices fall back to off when missing or not understood", () => {
  expect(parseViewChoices(undefined)).toEqual(off);
  expect(parseViewChoices({ focus: true })).toEqual({ ...off, focus: true });
  expect(parseViewChoices({ focus: "yes", goalLine: true })).toEqual({
    ...off,
    goalLine: true,
  });
  // Choices saved before Book details and smart punctuation were added.
  expect(parseViewChoices({ focus: true, goalLine: true })).toEqual({
    ...off,
    focus: true,
    goalLine: true,
  });
  expect(parseViewChoices({ bookDetails: true, smartPunctuation: 1 })).toEqual({
    ...off,
    bookDetails: true,
  });
  expect(parseViewChoices("focus")).toEqual(off);
});

test("a changed choice is saved once and announced to the views", () => {
  const saved: ViewChoices[] = [];
  const choices = createViewChoices({
    load: () => ({ focus: false, goalLine: true }),
    save: (value) => saved.push(value),
  });
  let renders = 0;
  const unsubscribe = choices.subscribe(() => renders++);
  choices.set({ goalLine: true });
  expect(saved).toEqual([]);
  choices.set({ focus: true });
  expect(choices.get()).toEqual({ ...off, focus: true, goalLine: true });
  expect(saved).toEqual([{ ...off, focus: true, goalLine: true }]);
  expect(renders).toBe(1);
  choices.set({ bookDetails: true });
  choices.set({ smartPunctuation: true });
  expect(saved.at(-1)).toEqual({
    focus: true,
    goalLine: true,
    bookDetails: true,
    smartPunctuation: true,
  });
  expect(renders).toBe(3);
  unsubscribe();
  choices.set({ focus: false });
  expect(renders).toBe(3);
});

test("focus mode answers Ctrl+Shift+F, or Command+Shift+F on Apple devices", () => {
  const key = (
    pressed: Partial<
      Record<"ctrlKey" | "metaKey" | "shiftKey" | "altKey", boolean>
    >,
  ) => ({
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    code: "KeyF",
    ...pressed,
  });
  expect(isFocusShortcut(key({ ctrlKey: true, shiftKey: true }), false)).toBe(
    true,
  );
  expect(isFocusShortcut(key({ metaKey: true, shiftKey: true }), true)).toBe(
    true,
  );
  expect(isFocusShortcut(key({ ctrlKey: true, shiftKey: true }), true)).toBe(
    false,
  );
  expect(isFocusShortcut(key({ ctrlKey: true }), false)).toBe(false);
  expect(
    isFocusShortcut(
      key({ ctrlKey: true, shiftKey: true, altKey: true }),
      false,
    ),
  ).toBe(false);
  expect(describeKeys("Mod-Shift-f", false)).toEqual({
    text: "Ctrl+Shift+F",
    aria: "Control+Shift+F",
  });
  expect(describeKeys("Mod-Shift-f", true)).toEqual({
    text: "⌘⇧F",
    aria: "Meta+Shift+F",
  });
});
