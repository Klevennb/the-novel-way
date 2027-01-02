import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";

const fixture = (name: string) =>
  readFile(new URL(`./fixtures/clipboard/${name}`, import.meta.url), "utf8");

async function read(page: Page, html: string, text: string) {
  return page.evaluate(
    async ({ html, text }) => {
      const path = "/src/features/manuscript/index.ts";
      const { readPaste }: typeof import("../../src/features/manuscript") =
        await import(path);
      const result = readPaste({ html, text, files: 0 });
      if (result.kind !== "formatted") return result;
      return {
        kind: result.kind,
        removed: [...result.removed].sort(),
        blocks: result.document.blocks.map((block) => {
          const { id, ...semantic } = block;
          if (!id) throw new Error("Missing block identity");
          return semantic;
        }),
      };
    },
    { html, text },
  );
}

const plain = (text: string) => ({ text, marks: [] });
const italic = (text: string) => ({ text, marks: ["italic"] });
const bold = (text: string) => ({ text, marks: ["bold"] });
const paragraph = (...runs: object[]) => ({ kind: "paragraph", runs });

test("Word's clipboard keeps its paragraphs, headings and emphasis", async ({
  page,
}) => {
  await openBook(page);
  const result = await read(
    page,
    await fixture("word-365.html"),
    await fixture("word-365.txt"),
  );
  expect(result).toEqual({
    kind: "formatted",
    removed: ["links", "lists", "small-headings", "styling", "underlining"],
    blocks: [
      { kind: "heading", level: 1, runs: [plain("Chapter One")] },
      paragraph(
        plain("Rain fell on the "),
        italic("roofs"),
        plain(" of the old town, and "),
        bold("nobody"),
        plain(" came. It was "),
        { text: "never", marks: ["bold", "italic"] },
        plain(" over, she thought — not in “Café Lumière”."),
      ),
      paragraph(),
      paragraph(
        plain("Styled words in red Garamond."),
        plain(" Then plain, then "),
        italic(
          "a long italic phrase that wraps across the line in the clipboard source so the copied markup breaks its lines",
        ),
        plain("."),
      ),
      { kind: "heading", level: 2, runs: [plain("Part Two")] },
      paragraph(plain("A smaller heading")),
      paragraph(plain("First bullet")),
      paragraph(plain("Second bullet")),
      paragraph(plain("First step")),
      paragraph(plain("Second step")),
      // Word's Quote style is italic: only the word set apart stays italic.
      {
        kind: "quotation",
        runs: [plain("A quoted line with "), italic("emphasis")],
      },
      paragraph(plain("See "), plain("the map"), plain(" for the route.")),
      paragraph(plain("Last line.")),
    ],
  });
});

test("Google Docs' clipboard keeps emphasis inside its bold wrapper", async ({
  page,
}) => {
  await openBook(page);
  const result = await read(
    page,
    await fixture("google-docs.html"),
    await fixture("google-docs.txt"),
  );
  expect(result).toEqual({
    kind: "formatted",
    removed: ["links", "lists", "small-headings", "styling", "underlining"],
    blocks: [
      { kind: "heading", level: 1, runs: [plain("Chapter One")] },
      paragraph(
        plain("Rain fell on the "),
        italic("roofs"),
        plain(" of the old town, and "),
        bold("nobody"),
        plain(" came. It was "),
        { text: "never", marks: ["bold", "italic"] },
        plain(" over, she thought — not in “Café Lumière”."),
      ),
      paragraph(),
      paragraph(
        plain("Styled words in red Garamond."),
        plain(" Then plain, then "),
        italic(
          "a long italic phrase that wraps across the line in the clipboard source so the copied markup breaks its lines",
        ),
        plain("."),
      ),
      { kind: "heading", level: 2, runs: [plain("Part Two")] },
      paragraph(italic("A smaller heading")),
      paragraph(plain("First bullet")),
      paragraph(plain("Second bullet")),
      paragraph(plain("First step")),
      paragraph(plain("Second step")),
      // Google Docs turns Word's Quote style into a centred grey paragraph.
      paragraph(plain("A quoted line with "), italic("emphasis")),
      paragraph(plain("See "), plain("the map"), plain(" for the route.")),
      paragraph(plain("Last line.")),
    ],
  });
});

test("nested spans, hidden text and pictures are read without losing text", async ({
  page,
}) => {
  await openBook(page);
  const result = await read(
    page,
    '<div><span><span style="font-style:italic"><span>deep</span> <b>both</b></span></span><span style="display:none">secret</span><img src="x.png" alt="map"></div><blockquote><p>One</p><p>Two</p></blockquote><table><tr><td>Cell</td></tr></table><p>\n<span>\n</span>\nLed in\nby breaks\n</p>',
    "deep both",
  );
  expect(result).toEqual({
    kind: "formatted",
    removed: ["hidden-text", "pictures", "tables"],
    blocks: [
      paragraph(italic("deep"), italic(" "), {
        text: "both",
        marks: ["bold", "italic"],
      }),
      { kind: "quotation", runs: [plain("One")] },
      { kind: "quotation", runs: [plain("Two")] },
      paragraph(plain("Cell")),
      paragraph(plain("Led in by breaks")),
    ],
  });
});

async function paste(page: Page, html: string, text: string) {
  await page
    .getByRole("textbox", { name: "Chapter text", exact: true })
    .evaluate(
      (element, { html, text }) => {
        const data = new DataTransfer();
        if (html) data.setData("text/html", html);
        data.setData("text/plain", text);
        const event = new Event("paste", { bubbles: true, cancelable: true });
        Object.defineProperty(event, "clipboardData", { value: data });
        element.dispatchEvent(event);
      },
      { html, text },
    );
}

test("pasting from Word keeps italics and says what was left out", async ({
  page,
}) => {
  await openBook(page);
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  const editor = page.getByRole("textbox", {
    name: "Chapter text",
    exact: true,
  });
  await editor.click();
  await paste(
    page,
    await fixture("word-365.html"),
    await fixture("word-365.txt"),
  );
  await expect(editor.locator("h1")).toHaveText("Chapter One");
  await expect(editor.locator("em").first()).toHaveText("roofs");
  await expect(editor.locator("strong").first()).toHaveText("nobody");
  await expect(editor.locator("blockquote em")).toHaveText("emphasis");
  const notice = page.locator(".paste-notice");
  await expect(notice).toBeVisible();
  await expect(notice).toContainText(
    "Pasted. Left out: fonts and colors, underlining, links, list formatting, heading levels below 3.",
  );
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.reload();
  await expect(editor.locator("em").first()).toHaveText("roofs");
  await expect(notice).toBeHidden();
});

test("pasting from Google Docs keeps emphasis without making everything bold", async ({
  page,
}) => {
  await openBook(page);
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  const editor = page.getByRole("textbox", {
    name: "Chapter text",
    exact: true,
  });
  await editor.click();
  await paste(
    page,
    await fixture("google-docs.html"),
    await fixture("google-docs.txt"),
  );
  await expect(editor.locator("h1")).toHaveText("Chapter One");
  // Google wraps the whole copy in <b style="font-weight:normal">.
  await expect(editor.locator("strong")).toHaveText(["nobody", "never"]);
  await expect(editor.locator("em").first()).toHaveText("roofs");
  await expect(editor).toContainText("Last line.");
  await expect(page.locator(".paste-notice")).toContainText(
    "Pasted. Left out: fonts and colors, underlining, links, list formatting, heading levels below 3.",
  );
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.reload();
  await expect(editor.locator("strong")).toHaveText(["nobody", "never"]);
});

test("the paste note can be dismissed and a fallback says it lost formatting", async ({
  page,
}) => {
  await openBook(page);
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  const editor = page.getByRole("textbox", {
    name: "Chapter text",
    exact: true,
  });
  await editor.click();
  await paste(
    page,
    '<p><a href="https://example.org/">A link</a></p>',
    "A link",
  );
  const notice = page.locator(".paste-notice");
  await expect(notice).toContainText("Left out: links.");
  await notice.getByRole("button", { name: "Dismiss", exact: true }).click();
  await expect(notice).toBeHidden();
  await expect(editor).toBeFocused();
  // The markup holds none of the text, so only the plain text goes in.
  await paste(page, '<img src="x.png">', " plain fallback");
  await expect(editor).toContainText("A link plain fallback");
  await expect(notice).toContainText(
    "The formatting couldn’t be read, so the text was pasted without it.",
  );
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(editor).toHaveText("A link");
});
