import { describe, expect, it } from "vitest";
import { EditorState, TextSelection } from "prosemirror-state";
import { editorSchema } from "../../src/features/manuscript/editor-schema";
import {
  TYPING_ROOM_LINES,
  isTypedChange,
  typingRoomScroll,
} from "../../src/features/manuscript/typing-room";

const LINE = 30;
const WINDOW_BOTTOM = 800;

function state() {
  const doc = editorSchema.node("doc", null, [
    editorSchema.node("paragraph", null, [editorSchema.text("The tide.")]),
  ]);
  return EditorState.create({ doc });
}

describe("typed changes", () => {
  it("counts typing, which changes the text and asks to be seen", () => {
    expect(isTypedChange(state().tr.insertText("x", 1).scrollIntoView())).toBe(
      true,
    );
  });

  it("ignores clicks and drags, which move the selection alone", () => {
    const current = state();
    const click = current.tr
      .setSelection(TextSelection.create(current.doc, 3))
      .setMeta("pointer", true)
      .scrollIntoView();
    expect(isTypedChange(click)).toBe(false);
  });

  it("ignores text dropped with the pointer", () => {
    const drop = state()
      .tr.insertText("x", 1)
      .setMeta("pointer", true)
      .scrollIntoView();
    expect(isTypedChange(drop)).toBe(false);
  });

  it("ignores changes made for the writer, such as placing notes", () => {
    expect(isTypedChange(state().tr.insertText("x", 1))).toBe(false);
  });
});

describe("room below the typed line", () => {
  it("scrolls nothing while three lines of room remain", () => {
    const caret = WINDOW_BOTTOM - LINE * TYPING_ROOM_LINES;
    expect(typingRoomScroll(caret, WINDOW_BOTTOM, LINE)).toBe(0);
    expect(typingRoomScroll(100, WINDOW_BOTTOM, LINE)).toBe(0);
  });

  it("scrolls just enough to restore three lines", () => {
    expect(typingRoomScroll(WINDOW_BOTTOM - 10, WINDOW_BOTTOM, LINE)).toBe(
      LINE * TYPING_ROOM_LINES - 10,
    );
  });

  it("brings a caret below the window back with its room", () => {
    expect(typingRoomScroll(WINDOW_BOTTOM + 40, WINDOW_BOTTOM, LINE)).toBe(
      40 + LINE * TYPING_ROOM_LINES,
    );
  });

  it("rounds a fractional line height up to whole pixels", () => {
    expect(typingRoomScroll(WINDOW_BOTTOM, WINDOW_BOTTOM, 30.6, 3)).toBe(92);
  });
});
