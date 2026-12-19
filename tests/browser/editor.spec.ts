import { test, expect } from "./fixtures";

test("a real editor preserves fixture content and notes through typing, splitting, and undo", async ({
  page,
}) => {
  await page.goto("/experiments.html");
  const editor = page.locator(".ProseMirror");
  await expect(editor).toBeVisible();
  await editor.locator("p").first().click();
  await page.keyboard.press("Home");
  await expect
    .poll(() => page.evaluate(() => window.getSelection()?.anchorOffset))
    .toBe(0);
  await page.keyboard.type("Dear ");
  await expect(page.locator("#editor-result")).toContainText(
    "Dear Hello world",
  );
  const inserted = JSON.parse(await page.locator("#editor-result").innerText());
  expect(inserted.notes[0].anchor).toEqual({
    kind: "range",
    from: { blockId: "opening", offset: 11 },
    to: { blockId: "opening", offset: 16 },
    excerpt: "world",
    context: { before: "Dear Hello ", after: "" },
  });
  await page.keyboard.press("Enter");
  const snapshot = JSON.parse(await page.locator("#editor-result").innerText());
  expect(
    new Set(snapshot.document.blocks.map((block: { id: string }) => block.id))
      .size,
  ).toBe(snapshot.document.blocks.length);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.locator("#editor-result")).toContainText(
    "PRIVATE: keep this thought",
  );
});

test("all supported elements and anchor transformations round-trip in the real browser", async ({
  page,
}) => {
  await page.goto("/experiments.html");
  const result = await page.evaluate(() => {
    const { openEditor, manuscriptFixture, noteFixture } = window.experiments;
    const opened = openEditor(manuscriptFixture, noteFixture);
    if (opened.kind !== "editable") throw new Error(opened.reason);
    const before = opened.session.read();
    opened.session.apply({
      kind: "split",
      at: { blockId: "opening", offset: 8 },
      newBlockId: "right",
    });
    const split = opened.session.read();
    opened.session.apply({ kind: "merge", leftBlockId: "opening" });
    const merged = opened.session.read();
    opened.session.apply({
      kind: "delete",
      from: { blockId: "opening", offset: 6 },
      to: { blockId: "opening", offset: 11 },
    });
    const detached = opened.session.read();
    opened.session.undo();
    const undo = opened.session.read();
    opened.session.redo();
    return {
      original: { document: manuscriptFixture, notes: noteFixture },
      before,
      split,
      merged,
      detached,
      undo,
      redo: opened.session.read(),
    };
  });
  expect(result.before).toEqual(result.original);
  expect(result.split.notes[0]?.anchor).toEqual({
    kind: "range",
    from: { blockId: "opening", offset: 6 },
    to: { blockId: "right", offset: 3 },
    // Mapping refreshes the private excerpt and context of a live passage.
    excerpt: "wo\nrld",
    context: { before: "Hello ", after: "" },
  });
  expect(result.merged).toEqual({
    document: result.original.document,
    notes: result.original.notes.map((note) =>
      note.anchor.kind === "range"
        ? {
            ...note,
            anchor: {
              ...note.anchor,
              context: { before: "Hello ", after: "" },
            },
          }
        : note,
    ),
  });
  expect(result.detached.notes[0]?.anchor.kind).toBe("detached");
  // Undo returns to the state just before the deletion.
  expect(result.undo).toEqual(result.merged);
  expect(result.redo).toEqual(result.detached);
});

test("unknown and malformed input is preserved instead of stripped", async ({
  page,
}) => {
  await page.goto("/experiments.html");
  const result = await page.evaluate(() => {
    const unknown = {
      version: 99,
      blocks: [{ id: "future", kind: "music", payload: "irreplaceable" }],
    };
    return window.experiments.openEditor(unknown);
  });
  expect(result.kind).toBe("read-only");
  if (result.kind === "read-only")
    expect(result.raw).toEqual({
      version: 99,
      blocks: [{ id: "future", kind: "music", payload: "irreplaceable" }],
    });
});

test("keyboard history and remounting preserve canonical writing and release the view", async ({
  page,
}) => {
  await page.goto("/experiments.html");
  const editor = page.locator(".ProseMirror");
  await editor.locator("p").first().click();
  await page.keyboard.press("End");
  await page.keyboard.type(" preserved");
  await expect(page.locator("#editor-result")).toContainText("world preserved");
  await page.keyboard.press("Control+z");
  await expect(page.locator("#editor-result")).not.toContainText(
    "world preserved",
  );
  await page.keyboard.press("Control+y");
  await expect(page.locator("#editor-result")).toContainText("world preserved");
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+Shift+z");
  await expect(page.locator("#editor-result")).toContainText("world preserved");
  const result = await page.evaluate(() => {
    const opened = window.experiments.openEditor(
      window.experiments.manuscriptFixture,
    );
    if (opened.kind !== "editable") throw new Error(opened.reason);
    const host = document.createElement("div");
    document.body.append(host);
    opened.session.mount(host);
    const unmount = opened.session.mount(host);
    const mounted = host.querySelectorAll(".ProseMirror").length;
    unmount();
    const remaining = host.childElementCount;
    host.remove();
    return { mounted, remaining, snapshot: opened.session.read().document };
  });
  expect(result.mounted).toBe(1);
  expect(result.remaining).toBe(0);
  expect(result.snapshot.blocks.length).toBeGreaterThan(0);
});
