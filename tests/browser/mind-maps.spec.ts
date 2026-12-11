import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";

const maps = (page: Page) => page.locator("#mind-maps");
const canvasNode = (page: Page, title: string) =>
  maps(page).locator(".mind-map-node", { hasText: title });
const outline = (page: Page) => maps(page).getByRole("tree");
const item = (page: Page, title: string) =>
  outline(page).getByRole("treeitem", { name: title });

async function createBook(page: Page, text = "Three chapter words") {
  await page.goto("/writing.html");
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  await page.getByLabel("Chapter text", { exact: true }).fill(text);
  await expect(page.getByRole("status")).toHaveText("Saved");
}
async function openMaps(page: Page) {
  const summary = maps(page).getByText("Mind maps", { exact: true });
  await summary.focus();
  await page.keyboard.press("Enter");
}
async function createMap(page: Page, name: string, topic = "") {
  await maps(page).getByLabel("New map name").fill(name);
  await maps(page).getByLabel("Central topic").fill(topic);
  await maps(page).getByLabel("New map name").press("Enter");
}
async function addBranch(page: Page, title: string, sibling = false) {
  await maps(page).getByLabel("New branch title").fill(title);
  if (sibling)
    await maps(page)
      .getByRole("button", { name: "Add sibling branch" })
      .press("Enter");
  else await maps(page).getByLabel("New branch title").press("Enter");
}
async function takeControlIfNeeded(page: Page) {
  const takeover = page.getByRole("button", {
    name: "Take editing control",
    exact: true,
  });
  await expect(page.locator("#ownership")).toHaveText(/This tab|Read-only/);
  if (await takeover.isVisible()) {
    await takeover.click();
    await page
      .getByRole("button", { name: "Take control", exact: true })
      .click();
  }
}
const saved = (page: Page) =>
  expect(
    maps(page).getByText("Mind maps saved", { exact: true }),
  ).toBeVisible();
/** Visible outline rows, indented by level. */
async function outlineText(page: Page): Promise<string[]> {
  return outline(page)
    .getByRole("treeitem")
    .evaluateAll((rows) =>
      rows.map(
        (row) =>
          `${"  ".repeat(Number(row.getAttribute("aria-level")) - 1)}${row.firstChild?.textContent ?? ""}`,
      ),
    );
}

test("keyboard-only maps: branches, outline moves, collapse, links, trash and reopening", async ({
  page,
}) => {
  await createBook(page);
  await openMaps(page);
  await expect(maps(page)).toContainText("No mind maps yet.");
  await createMap(page, "Plot", "The storm year");
  await expect(canvasNode(page, "The storm year")).toBeFocused();
  await expect(maps(page)).not.toContainText("No mind maps yet.");
  await addBranch(page, "Arrival");
  await addBranch(page, "Departure", true);
  await addBranch(page, "The ferry");
  await maps(page).getByRole("button", { name: "Outline view" }).press("Enter");
  await expect
    .poll(() => outlineText(page))
    .toEqual(["The storm year", "  Arrival", "  Departure", "    The ferry"]);
  // Arrow keys move focus; Alt+arrows restructure.
  await expect(item(page, "The ferry")).toBeFocused();
  await page.keyboard.press("Alt+ArrowLeft");
  await expect
    .poll(() => outlineText(page))
    .toEqual(["The storm year", "  Arrival", "  Departure", "  The ferry"]);
  await expect(item(page, "The ferry")).toBeFocused();
  await page.keyboard.press("Alt+ArrowUp");
  await page.keyboard.press("Alt+ArrowRight");
  await expect
    .poll(() => outlineText(page))
    .toEqual(["The storm year", "  Arrival", "    The ferry", "  Departure"]);
  await page.keyboard.press("ArrowLeft");
  await expect(item(page, "Arrival")).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(item(page, "Arrival")).toHaveAttribute("aria-expanded", "false");
  await expect
    .poll(() => outlineText(page))
    .toEqual(["The storm year", "  Arrival", "  Departure"]);
  await page.keyboard.press("ArrowRight");
  await expect(item(page, "Arrival")).toHaveAttribute("aria-expanded", "true");
  // Enter edits the focused node.
  await page.keyboard.press("Enter");
  await expect(maps(page).getByLabel("Node title")).toBeFocused();
  await maps(page).getByLabel("Node title").fill("Arrival by sea");
  await maps(page).getByLabel("Node notes").fill("Rain — 雨");
  await maps(page).getByLabel("Node title").press("Enter");
  await expect(item(page, "Arrival by sea")).toContainText("Rain — 雨");
  // Reparent through the labeled select and link a chapter.
  await item(page, "Departure").click();
  await maps(page)
    .getByLabel("Move branch under")
    .selectOption({ label: "The ferry" });
  await maps(page)
    .getByRole("button", { name: "Move to chosen node" })
    .press("Enter");
  await expect
    .poll(() => outlineText(page))
    .toEqual([
      "The storm year",
      "  Arrival by sea",
      "    The ferry",
      "      Departure",
    ]);
  await maps(page)
    .getByLabel("Chapter to link to node")
    .selectOption({ label: "Chapter 1" });
  await maps(page)
    .getByRole("button", { name: "Link chapter to node" })
    .press("Enter");
  await expect(
    maps(page).getByRole("button", { name: "Unlink Chapter 1" }),
  ).toBeVisible();
  // Delete removes a branch with its descendants into map trash.
  await item(page, "The ferry").focus();
  await page.keyboard.press("Delete");
  await expect
    .poll(() => outlineText(page))
    .toEqual(["The storm year", "  Arrival by sea"]);
  const restoreBranch = maps(page).getByRole("button", {
    name: "Restore branch The ferry (2 nodes) under Arrival by sea",
  });
  await expect(restoreBranch).toBeVisible();
  // A second map is independent; removing it keeps it in map trash.
  await createMap(page, "Characters");
  await expect(maps(page).getByLabel("Open mind map")).toHaveValue(/.+/);
  await expect(item(page, "Characters")).toBeVisible();
  await maps(page).getByRole("button", { name: "Remove map" }).press("Enter");
  await expect(
    maps(page).getByRole("button", { name: "Restore map Characters" }),
  ).toBeFocused();
  await saved(page);
  await expect(page.locator("#word-count")).toHaveText("3 words");

  await page.reload();
  await takeControlIfNeeded(page);
  await openMaps(page);
  await maps(page).getByRole("button", { name: "Outline view" }).click();
  await expect
    .poll(() => outlineText(page))
    .toEqual(["The storm year", "  Arrival by sea"]);
  await restoreBranch.press("Enter");
  await expect
    .poll(() => outlineText(page))
    .toEqual([
      "The storm year",
      "  Arrival by sea",
      "    The ferry",
      "      Departure",
    ]);
  await item(page, "Departure").click();
  await expect(
    maps(page).getByRole("button", { name: "Unlink Chapter 1" }),
  ).toBeVisible();
  await maps(page)
    .getByRole("button", { name: "Restore map Characters" })
    .click();
  await expect(maps(page).getByLabel("Open mind map")).toContainText(
    "Characters",
  );
  await maps(page).getByLabel("Open mind map").selectOption({ label: "Plot" });
  await maps(page).getByLabel("Map name", { exact: true }).fill("Plot outline");
  await maps(page).getByLabel("Map name", { exact: true }).press("Enter");
  await expect(
    maps(page).getByLabel("Open mind map").locator("option"),
  ).toHaveText(["Plot outline", "Characters"]);
  await saved(page);
  // Map text never reaches the reader.
  await page.goto("/reader.html");
  await expect(page.locator("main")).toContainText("Three chapter words");
  await expect(page.locator("body")).not.toContainText("Rain — 雨");
});

test("dragging a branch onto a node reparents it, Escape cancels, and the view persists", async ({
  page,
}) => {
  await createBook(page);
  await openMaps(page);
  await createMap(page, "Plot");
  await addBranch(page, "Arrival");
  await addBranch(page, "Departure", true);
  await maps(page).locator(".mind-map-viewport").scrollIntoViewIfNeeded();
  const drag = async (from: string, to: string, cancel = false) => {
    const source = await canvasNode(page, from).boundingBox();
    const target = await canvasNode(page, to).boundingBox();
    if (!source || !target) throw new Error("Node is not visible");
    await page.mouse.move(source.x + 20, source.y + 20);
    await page.mouse.down();
    await page.mouse.move(target.x + 30, target.y + 20, { steps: 8 });
    await expect(canvasNode(page, from)).toHaveClass(/dragging/);
    await expect(canvasNode(page, to)).toHaveClass(/drop-target/);
    if (cancel) await page.keyboard.press("Escape");
    await page.mouse.up();
  };
  await drag("Departure", "Arrival", true);
  await expect(maps(page)).toContainText("Move cancelled.");
  await expect(canvasNode(page, "Departure")).not.toHaveClass(/dragging/);
  await maps(page).getByRole("button", { name: "Outline view" }).click();
  await expect
    .poll(() => outlineText(page))
    .toEqual(["Plot", "  Arrival", "  Departure"]);
  await maps(page).getByRole("button", { name: "Map view" }).click();
  await maps(page).locator(".mind-map-viewport").scrollIntoViewIfNeeded();
  await drag("Departure", "Arrival");
  await maps(page).getByRole("button", { name: "Outline view" }).click();
  await expect
    .poll(() => outlineText(page))
    .toEqual(["Plot", "  Arrival", "    Departure"]);
  // Collapse from the map, zoom by button and pan by dragging the background.
  await maps(page).getByRole("button", { name: "Map view" }).click();
  await maps(page).getByRole("button", { name: "Collapse Arrival" }).click();
  await expect(canvasNode(page, "Departure")).toHaveCount(0);
  await maps(page).getByRole("button", { name: "Zoom in" }).click();
  await expect(maps(page)).toContainText("Zoom 125%");
  await maps(page).locator(".mind-map-viewport").scrollIntoViewIfNeeded();
  const viewport = await maps(page).locator(".mind-map-viewport").boundingBox();
  if (!viewport) throw new Error("Viewport is not visible");
  await page.mouse.move(viewport.x + viewport.width - 30, viewport.y + 300);
  await page.mouse.down();
  await page.mouse.move(viewport.x + viewport.width - 130, viewport.y + 250, {
    steps: 5,
  });
  await page.mouse.up();
  const stage = maps(page).locator(".mind-map-stage");
  await expect(stage).toHaveCSS(
    "transform",
    "matrix(1.25, 0, 0, 1.25, -100, -50)",
  );
  await saved(page);
  await page.reload();
  await takeControlIfNeeded(page);
  await openMaps(page);
  await expect(stage).toHaveCSS(
    "transform",
    "matrix(1.25, 0, 0, 1.25, -100, -50)",
  );
  await expect(
    maps(page).getByRole("button", { name: "Expand Arrival" }),
  ).toBeVisible();
  await maps(page).getByRole("button", { name: "Reset view" }).click();
  await expect(stage).toHaveCSS("transform", "matrix(1, 0, 0, 1, 0, 0)");
});

test("a failed map save keeps changes and typed text, and retry saves them", async ({
  page,
}) => {
  await createBook(page);
  await openMaps(page);
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    (window as unknown as { restorePut: () => void }).restorePut = () => {
      IDBObjectStore.prototype.put = original;
    };
    IDBObjectStore.prototype.put = function (
      ...args: Parameters<IDBObjectStore["put"]>
    ) {
      if (this.name === "books")
        throw new DOMException("No space", "QuotaExceededError");
      return original.apply(this, args);
    };
  });
  await createMap(page, "Harbour plans");
  await expect(
    maps(page).getByText("Mind map save failed", { exact: true }),
  ).toBeVisible();
  await expect(maps(page).getByRole("alert").first()).toContainText(
    "Your mind map changes are kept.",
  );
  await maps(page).getByLabel("New branch title").fill("Typed but not added");
  const downloading = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download recovery copy", exact: true })
    .click();
  const path = await (await downloading).path();
  if (!path) throw new Error("Missing recovery copy");
  const recovery = JSON.parse(await readFile(path, "utf8"));
  expect(recovery.book.mindMaps.maps[0].name).toBe("Harbour plans");
  expect(recovery.unprocessedMindMaps.node.newBranch.title).toBe(
    "Typed but not added",
  );
  await page.evaluate(() =>
    (window as unknown as { restorePut: () => void }).restorePut(),
  );
  await maps(page)
    .getByRole("button", { name: "Retry saving mind maps" })
    .click();
  await saved(page);
  await expect(maps(page).getByLabel("New branch title")).toHaveValue(
    "Typed but not added",
  );
  await maps(page).getByLabel("New branch title").fill("");
  await page.reload();
  await takeControlIfNeeded(page);
  await openMaps(page);
  await expect(canvasNode(page, "Harbour plans")).toBeVisible();
});

test("read-only tabs show maps without changing them and keep typed text", async ({
  page,
  context,
}) => {
  await createBook(page);
  await openMaps(page);
  await createMap(page, "Plot");
  await saved(page);
  const second = await context.newPage();
  await second.goto("/writing.html");
  await openMaps(second);
  await expect(maps(second)).toContainText(
    "Read-only. Take editing control to change mind maps.",
  );
  await expect(canvasNode(second, "Plot")).toBeVisible();
  await expect(
    maps(second).getByRole("button", { name: "Create map" }),
  ).toBeDisabled();
  await expect(
    maps(second).getByRole("button", { name: "Add child branch" }),
  ).toBeDisabled();
  await maps(page).getByLabel("Node notes").fill("Draft in owner tab");
  await second
    .getByRole("button", { name: "Take editing control", exact: true })
    .click();
  await second
    .getByRole("button", { name: "Take control", exact: true })
    .click();
  await expect(
    maps(page).getByRole("button", { name: "Add child branch" }),
  ).toBeDisabled();
  await expect(maps(page).getByLabel("Node notes")).toHaveValue(
    "Draft in owner tab",
  );
  await second.close();
});

test("copy a selected node with the keyboard into independent board and list cards", async ({
  page,
}) => {
  await createBook(page);
  await openMaps(page);
  await createMap(page, "Plot", "Arrival");
  await saved(page);
  const copy = maps(page).getByRole("button", {
    name: "Copy to idea board",
    exact: true,
  });
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    (window as unknown as { restorePut: () => void }).restorePut = () => {
      IDBObjectStore.prototype.put = original;
    };
    IDBObjectStore.prototype.put = function (
      ...args: Parameters<IDBObjectStore["put"]>
    ) {
      if (this.name === "books")
        throw new DOMException("No space", "QuotaExceededError");
      return original.apply(this, args);
    };
  });
  await copy.focus();
  await page.keyboard.press("Enter");
  await expect(
    maps(page).getByText("Mind map save failed", { exact: true }),
  ).toBeVisible();
  await expect(copy).toBeDisabled();
  await page.evaluate(() =>
    (window as unknown as { restorePut: () => void }).restorePut(),
  );
  await maps(page)
    .getByRole("button", { name: "Retry saving mind maps" })
    .press("Enter");
  await saved(page);
  const board = page.locator("#idea-board");
  await board.getByText("Idea board", { exact: true }).click();
  const card = board.locator(".idea-card", { hasText: "Arrival" });
  await expect(card).toHaveCount(1);
  await board
    .getByRole("button", { name: "List view", exact: true })
    .press("Enter");
  await expect(
    board.getByRole("list", { name: "Idea cards in list order" }),
  ).toContainText("Arrival");
  await maps(page)
    .getByLabel("Node title", { exact: true })
    .fill("New arrival");
  await expect(copy).toBeDisabled();
  await maps(page)
    .getByRole("button", { name: "Save node", exact: true })
    .press("Enter");
  await saved(page);
  await expect(
    board.getByRole("list", { name: "Idea cards in list order" }),
  ).not.toContainText("New arrival");
  await page.reload();
  await openMaps(page);
  await expect(
    maps(page).getByLabel("Node title", { exact: true }),
  ).toHaveValue("New arrival");
  await board.getByText("Idea board", { exact: true }).click();
  await expect(card).toHaveCount(1);
});
