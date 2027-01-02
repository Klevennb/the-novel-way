import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import { breakBookSaves, retrySaveAfterRepair } from "./storage-failure";

test("formatted writing survives undo, redo, preferences and reopening", async ({
  page,
}) => {
  await openBook(page);
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  const editor = page.getByRole("textbox", {
    name: "Chapter text",
    exact: true,
  });
  await editor.fill("Exact café words");
  await editor.press("ControlOrMeta+a");
  await page.getByRole("button", { name: "Bold", exact: true }).click();
  await expect(editor.locator("strong")).toHaveText("Exact café words");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(editor.locator("strong")).toHaveCount(0);
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(editor.locator("strong")).toHaveText("Exact café words");
  await page.getByText("Writing preferences", { exact: true }).click();
  await page.getByLabel("Writing font", { exact: true }).selectOption("mono");
  await page.getByLabel("Writing size (px)").fill("22");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.reload();
  await expect(editor.locator("strong")).toHaveText("Exact café words");
  await page.getByText("Writing preferences", { exact: true }).click();
  await expect(page.getByLabel("Writing font", { exact: true })).toHaveValue(
    "mono",
  );
  await expect(page.getByLabel("Writing size (px)")).toHaveValue("22");
});

test("paste keeps emphasis and asks before pasting copied footnotes as plain text", async ({
  page,
}) => {
  await openBook(page);
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  const editor = page.getByRole("textbox", {
    name: "Chapter text",
    exact: true,
  });
  await editor.fill("Keep existing writing");
  await editor.press("End");
  await editor.evaluate((element) => {
    const data = new DataTransfer();
    data.setData(
      "text/html",
      "<p><strong> supported</strong> <em>prose</em></p>",
    );
    data.setData("text/plain", " supported prose");
    const event = new Event("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "clipboardData", { value: data });
    element.dispatchEvent(event);
  });
  await expect(editor.locator("strong")).toHaveText(" supported");
  await expect(editor.locator("em")).toHaveText("prose");
  await editor.press("End");
  await editor.evaluate((element) => {
    const data = new DataTransfer();
    data.setData(
      "text/html",
      '<p>hidden loss<sup class="footnote-marker" data-footnote-id="f1"></sup></p>',
    );
    data.setData("text/plain", " visible fallback");
    const event = new Event("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "clipboardData", { value: data });
    element.dispatchEvent(event);
  });
  await expect(page.getByRole("dialog")).toContainText("Paste as plain text?");
  await expect(editor).not.toContainText("hidden loss");
  await expect(editor).toContainText("Keep existing writing");
  await page
    .getByRole("button", { name: "Paste plain text", exact: true })
    .click();
  await expect(editor).toContainText("visible fallback");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(editor).not.toContainText("visible fallback");
  await expect(editor.locator("strong")).toHaveText(" supported");
});

test("all prose formats preserve exact text and identities and scene breaks preserve selections", async ({
  page,
}) => {
  await openBook(page);
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  const editor = page.getByRole("textbox", {
    name: "Chapter text",
    exact: true,
  });
  await editor.fill("Exact Unicode café 星");
  const identity = await editor.locator("p").getAttribute("data-block-id");
  for (const [label, tag] of [
    ["Heading 1", "h1"],
    ["Heading 2", "h2"],
    ["Heading 3", "h3"],
    ["Quotation", "blockquote"],
    ["Paragraph", "p"],
  ]) {
    await editor.press("ControlOrMeta+a");
    await page.getByRole("button", { name: label, exact: true }).click();
    await expect(editor.locator(tag ?? "p")).toHaveText(
      "Exact Unicode café 星",
    );
    await expect(editor.locator(tag ?? "p")).toHaveAttribute(
      "data-block-id",
      identity ?? "missing",
    );
    await expect(
      page.getByRole("button", { name: label, exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
  }
  await page.getByRole("button", { name: "Italic", exact: true }).click();
  await expect(editor.locator("em")).toHaveText("Exact Unicode café 星");
  await page.getByRole("button", { name: "Scene break", exact: true }).click();
  await expect(editor.locator("hr")).toHaveCount(1);
  await expect(editor.locator("p")).toHaveText("Exact Unicode café 星");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.reload();
  await expect(editor.locator("hr")).toHaveCount(1);
  await expect(editor.locator("em")).toHaveText("Exact Unicode café 星");
});

test("paste reading keeps canonical semantics and names what it leaves out", async ({
  page,
}) => {
  await openBook(page);
  const result = await page.evaluate(async () => {
    const path = "/src/features/manuscript/index.ts";
    const {
      readPaste,
      plainTextPaste,
    }: typeof import("../../src/features/manuscript") = await import(path);
    const read = (html: string, text: string) =>
      readPaste({ html, text, files: 0 });
    const rich = read(
      "<h1>Title</h1><h2>Two</h2><h3>Three</h3><blockquote><b>Exact</b><i> prose</i></blockquote><hr><p>A<br>B</p>",
      "fallback",
    );
    const normalize = (value: typeof rich) =>
      value.kind === "formatted"
        ? value.document.blocks.map((block) => {
            const { id, ...semantic } = block;
            if (!id) throw new Error("Missing block identity");
            return semantic;
          })
        : value;
    return {
      rich: normalize(rich),
      plain: plainTextPaste("one\r\ntwo\rthree").blocks.map((block) =>
        "runs" in block ? block.runs : [],
      ),
      leftOut: [
        "<ul><li>list</li></ul>",
        '<p style="color:red">style</p>',
        "<div><p>nested</p></div>",
        '<p><a href="https://example.org">link</a></p>',
      ].map((html) => {
        const value = read(html, "ignored");
        return value.kind === "formatted"
          ? {
              text: value.document.blocks.map((block) =>
                "runs" in block ? block.runs : [],
              ),
              removed: value.removed,
            }
          : value.kind;
      }),
      script: read("<script>alert(1)</script>", "Exact fallback"),
      inline: normalize(
        read(
          "<span><b><strong>bold</strong></b> <em>italic</em></span>",
          "fallback",
        ),
      ),
    };
  });
  expect(result.rich).toEqual([
    { kind: "heading", level: 1, runs: [{ text: "Title", marks: [] }] },
    { kind: "heading", level: 2, runs: [{ text: "Two", marks: [] }] },
    { kind: "heading", level: 3, runs: [{ text: "Three", marks: [] }] },
    {
      kind: "quotation",
      runs: [
        { text: "Exact", marks: ["bold"] },
        { text: " prose", marks: ["italic"] },
      ],
    },
    { kind: "scene-break" },
    {
      kind: "paragraph",
      runs: [
        { text: "A", marks: [] },
        { text: "\n", marks: [] },
        { text: "B", marks: [] },
      ],
    },
  ]);
  expect(result.plain).toEqual([
    [{ text: "one", marks: [] }],
    [{ text: "two", marks: [] }],
    [{ text: "three", marks: [] }],
  ]);
  const run = (text: string) => [[{ text, marks: [] }]];
  expect(result.leftOut).toEqual([
    { text: run("list"), removed: ["lists"] },
    { text: run("style"), removed: ["styling"] },
    { text: run("nested"), removed: [] },
    { text: run("link"), removed: ["links"] },
  ]);
  // A script holds none of the text, so only the plain text is pasted.
  expect(result.script).toMatchObject({
    kind: "plain",
    document: { blocks: [{ runs: [{ text: "Exact fallback", marks: [] }] }] },
  });
  expect(result.inline).toEqual([
    {
      kind: "paragraph",
      runs: [
        { text: "bold", marks: ["bold"] },
        { text: " ", marks: [] },
        { text: "italic", marks: ["italic"] },
      ],
    },
  ]);
});

test("failed rich saves preserve the latest formatted draft and dated undo/redo activity", async ({
  page,
}) => {
  await openBook(page);
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  const editor = page.getByLabel("Chapter text", { exact: true });
  await editor.fill("Keep this draft");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await breakBookSaves(page);
  await editor.press("ControlOrMeta+a");
  await page.getByRole("button", { name: "Heading 1", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Save failed");
  await page.getByRole("button", { name: "Bold", exact: true }).click();
  await page.getByText("Writing preferences", { exact: true }).click();
  await page.getByLabel("Writing margins (px)").fill("24");
  const download = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download recovery copy", exact: true })
    .click();
  const path = await (await download).path();
  if (!path) throw new Error("Missing recovery");
  const { readFile } = await import("node:fs/promises");
  const recovered = JSON.parse(await readFile(path, "utf8"));
  expect(recovered.book.chapter.document.blocks).toMatchObject([
    {
      kind: "heading",
      level: 1,
      runs: [{ text: "Keep this draft", marks: ["bold"] }],
    },
  ]);
  expect(recovered.book.writingPreferences.margin).toBe(24);
  expect(
    recovered.book.activity.map((item: { before: number; after: number }) => [
      item.before,
      item.after,
    ]),
  ).toEqual([
    [0, 3],
    [3, 3],
    [3, 3],
  ]);
  await retrySaveAfterRepair(page);
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.reload();
  await expect(editor.locator("h1 strong")).toHaveText("Keep this draft");
});

test("empty clipboard formats never erase selected manuscript text", async ({
  page,
}) => {
  await openBook(page);
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  const editor = page.getByLabel("Chapter text", { exact: true });
  await editor.fill("Preserve this selection");
  await expect(page.getByRole("status")).toHaveText("Saved");
  for (const html of ["", "<p></p>", "<span></span>"]) {
    await editor.press("ControlOrMeta+a");
    await editor.evaluate((element, html) => {
      const data = new DataTransfer();
      data.setData("text/html", html);
      const event = new Event("paste", { bubbles: true, cancelable: true });
      Object.defineProperty(event, "clipboardData", { value: data });
      element.dispatchEvent(event);
    }, html);
    await expect(editor).toHaveText("Preserve this selection");
  }
});
