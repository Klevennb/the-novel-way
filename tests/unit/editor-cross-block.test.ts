import { expect, it } from "vitest";
import { openEditor } from "../../src/features/manuscript";
import {
  manuscriptFixture,
  noteFixture,
} from "../../experiments/fixtures/manuscript";

it("detaches an emptied cross-block passage and preserves its context through undo and redo", () => {
  const opened = openEditor(manuscriptFixture, noteFixture);
  if (opened.kind !== "editable") throw new Error(opened.reason);
  const session = opened.session;
  session.apply({
    kind: "split",
    at: { blockId: "opening", offset: 8 },
    newBlockId: "right",
  });
  session.apply({
    kind: "delete",
    from: { blockId: "opening", offset: 6 },
    to: { blockId: "opening", offset: 8 },
  });
  const partial = session.read();
  session.apply({
    kind: "delete",
    from: { blockId: "right", offset: 0 },
    to: { blockId: "right", offset: 3 },
  });
  const detached = session.read();
  expect(detached.notes[0]).toEqual({
    ...noteFixture[0],
    anchor: {
      kind: "detached",
      previous: partial.notes[0]?.anchor,
      reason: "content-removed",
    },
  });
  session.undo();
  expect(session.read()).toEqual(partial);
  session.redo();
  expect(session.read()).toEqual(detached);
});
