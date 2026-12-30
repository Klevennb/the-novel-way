import { expect, test } from "vitest";
import {
  EDITOR_SHORTCUTS,
  describeShortcut,
} from "../../src/features/manuscript";

test("shortcuts are described for Windows and Linux with Ctrl", () => {
  expect(describeShortcut("bold", false)).toEqual({
    text: "Ctrl+B",
    aria: "Control+B",
  });
  expect(describeShortcut("heading2", false)).toEqual({
    text: "Ctrl+Alt+2",
    aria: "Control+Alt+2",
  });
  expect(describeShortcut("scene-break", false)).toEqual({
    text: "Ctrl+Enter",
    aria: "Control+Enter",
  });
});

test("shortcuts are described for Apple devices with Command symbols", () => {
  expect(describeShortcut("italic", true)).toEqual({
    text: "⌘I",
    aria: "Meta+I",
  });
  expect(describeShortcut("footnote", true)).toEqual({
    text: "⌘⌥F",
    aria: "Meta+Alt+F",
  });
});

test("every shortcut is distinct, so no key does two things", () => {
  const keys = Object.values(EDITOR_SHORTCUTS);
  expect(new Set(keys).size).toBe(keys.length);
});
