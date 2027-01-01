import type { Page } from "@playwright/test";
import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import { prose } from "./transfer-helpers";

/** Only these confirm a permanent removal, so only these may be red. */
const PERMANENT_REMOVALS = [
  "Remove restore point",
  "Remove permanently",
  "Reclaim files",
];

interface Group {
  /** The dialog's or form's opening tag, to name it in a failure. */
  group: string;
  /** A form that saves as typed, so it has no action to mark. */
  autosaves: boolean;
  solid: { label: string; danger: boolean }[];
}

/**
 * Every dialog and form on the writing page, with the buttons that are
 * drawn solid, read from computed styles rather than markup.
 */
function solidActions(page: Page) {
  return page.evaluate(() => {
    const colorOf = (token: string) => {
      const probe = document.createElement("i");
      probe.style.color = `var(${token})`;
      document.body.append(probe);
      const color = getComputedStyle(probe).color;
      probe.remove();
      return color;
    };
    const accent = colorOf("--accent");
    const error = colorOf("--error");
    const solid = (button: HTMLButtonElement) =>
      [accent, error].includes(getComputedStyle(button).backgroundColor);
    const groups = document.querySelectorAll<HTMLElement>(
      ":is(#app, aside) :is(dialog, form)",
    );
    const inGroups = [...groups].map((group) => ({
      group: group.outerHTML.slice(0, group.outerHTML.indexOf(">") + 1),
      autosaves: group.matches(
        "#book-details form:not(#writing-goal form), #writing-goal form, #chapter-organization form[data-edit]",
      ),
      solid: [...group.querySelectorAll("button")].filter(solid).map((b) => ({
        label: b.textContent?.trim() ?? "",
        danger: getComputedStyle(b).backgroundColor === error,
      })),
    }));
    // Outside forms and dialogs, only a state is ever solid: a pressed
    // toggle, or the open chapter in the chapter list.
    const loose = [...document.querySelectorAll("button")]
      .filter((b) => !b.closest("dialog, form") && solid(b))
      .filter((b) => !b.matches('[aria-pressed="true"], [aria-current]'))
      .map((b) => b.textContent?.trim() ?? "");
    return { groups: inGroups, loose };
  });
}

test("each dialog and form on the writing page has one main action, or saves as typed", async ({
  page,
}) => {
  await openBook(page);
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  await prose(page).fill("The tide turned early.");
  await expect(page.locator("#save-status")).toHaveText("Saved");
  // Cards and maps bring their editing forms.
  await page.evaluate(() =>
    document
      .querySelectorAll<HTMLDetailsElement>(
        ":is(#idea-board, #mind-maps) details",
      )
      .forEach((details) => (details.open = true)),
  );
  const board = page.locator("#idea-board");
  await board.getByLabel("New card title").fill("Ada");
  await board.getByLabel("New card title").press("Enter");
  await board.locator(".idea-card", { hasText: "Ada" }).click();
  const maps = page.locator("#mind-maps");
  await maps.getByLabel("New map name").fill("Harbour");
  await maps.getByLabel("Central topic").fill("The town");
  await maps.getByLabel("New map name").press("Enter");
  await expect(maps.getByLabel("New branch title")).toBeVisible();
  await expect(page.locator("#save-status")).toHaveText("Saved");

  const { groups, loose } = await solidActions(page);
  expect(loose).toEqual([]);
  // The writing page's dialogs and its book, chapter, planning and
  // citation forms, at the least.
  expect(groups.length).toBeGreaterThanOrEqual(25);
  const autosaving = (groups as Group[]).filter((g) => g.autosaves);
  // Book details, the writing goal and chapter details save as typed.
  expect(autosaving).toHaveLength(3);
  for (const { group, solid, autosaves } of groups as Group[]) {
    if (autosaves) {
      expect(solid, group).toEqual([]);
      continue;
    }
    expect(solid, group).toHaveLength(1);
    const [action] = solid;
    expect(action?.danger, `${group} ${action?.label}`).toBe(
      PERMANENT_REMOVALS.includes(action?.label ?? ""),
    );
  }
  const labels = groups.flatMap(({ solid }) => solid.map((a) => a.label));
  for (const removal of PERMANENT_REMOVALS) expect(labels).toContain(removal);
  expect(labels).toEqual(
    expect.arrayContaining([
      "Write in this tab",
      "Save and continue",
      "Paste plain text",
      "Save footnote",
      "Add picture",
      "Create chapter",
      "Add card",
      "Create map",
      "Restore this backup",
    ]),
  );
});
