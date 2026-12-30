import { openBook } from "./book-navigation";
import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";
import {
  RELEASE_WIDTHS,
  invisibleFocus,
  faintFieldEdges,
  lowContrast,
  motion,
  overflow,
  smallTargets,
} from "./accessibility-audit";
import {
  bookWith,
  chapter,
  decodablePicture,
  longChapter,
  paragraph,
  seedBook,
} from "./reader-fixtures";
import { takeControlIfNeeded } from "./release-helpers";

/** Each release page, brought into the state the audit inspects. */
const SCREENS: Record<string, (page: Page) => Promise<void>> = {
  onboarding: async (page) => {
    await openBook(page);
    await expect(
      page.getByRole("button", { name: "Create book" }),
    ).toBeVisible();
  },
  writing: async (page) => {
    await openBook(page);
    await takeControlIfNeeded(page);
    // Every disclosure open: organization, board, maps, details, preferences.
    await page.evaluate(() => {
      for (const item of document.querySelectorAll("details")) item.open = true;
    });
  },
  reader: async (page) => {
    await openBook(page, "reader");
    await expect(page.locator("#reader-chapter-title")).toHaveText("Arrival");
    await page.evaluate(() => {
      for (const item of document.querySelectorAll("details")) item.open = true;
    });
  },
  "reader contents": async (page) => {
    await openBook(page, "reader");
    await expect(page.locator("#reader-chapter-title")).toHaveText("Arrival");
    const opener = page.getByRole("button", { name: "Contents" });
    if (await opener.isVisible()) await opener.click();
  },
  print: async (page) => {
    await openBook(page, "print");
    await expect(
      page.getByRole("group", { name: "Front matter" }),
    ).toBeVisible();
  },
  progress: async (page) => {
    await openBook(page, "progress");
    await expect(page.locator("#progress-total")).not.toBeEmpty();
  },
};

async function seedIllustratedBook(page: Page) {
  const picture = await decodablePicture();
  await seedBook(
    page,
    bookWith([
      {
        ...longChapter("c1", "Arrival", 6),
        status: "Drafting",
        wordTarget: 2000,
      },
      chapter("c2", "Departure", [
        paragraph("p1", "The harbour emptied at dawn."),
        {
          id: "pic",
          kind: "picture",
          assetId: picture.metadata.id,
          caption: "The old light",
          alt: "A lighthouse on a cliff",
          decorative: false,
          width: "medium",
        },
      ]),
    ]),
    [picture],
  );
}

for (const [name, open] of Object.entries(SCREENS)) {
  test(
    `${name}: layout, targets and contrast at release widths, larger text and reduced motion`,
    { tag: "@release" },
    async ({ page }) => {
      test.setTimeout(180_000);
      if (name === "onboarding") await openBook(page);
      else await seedIllustratedBook(page);
      for (const width of RELEASE_WIDTHS) {
        await page.setViewportSize({ width, height: 800 });
        await open(page);
        const findings = {
          width,
          overflow: Math.max(0, await overflow(page)),
          small: await smallTargets(page),
          contrast: await lowContrast(page),
        };
        expect(findings).toEqual({
          width,
          overflow: 0,
          small: [],
          contrast: [],
        });
      }
      // Doubled browser text still fits a phone.
      await page.setViewportSize({ width: 390, height: 800 });
      await open(page);
      await page.addStyleTag({ content: "html { font-size: 200%; }" });
      expect(await overflow(page)).toBeLessThanOrEqual(0);
      // The app uses no motion; reduced-motion preferences are trivially met.
      await page.emulateMedia({ reducedMotion: "reduce" });
      await open(page);
      expect(await motion(page)).toEqual([]);
    },
  );
}

for (const name of ["onboarding", "writing", "reader", "print", "progress"]) {
  test(
    `${name}: every keyboard focus stop shows a visible indicator`,
    { tag: "@release" },
    async ({ page }) => {
      if (name === "onboarding") await openBook(page);
      else await seedIllustratedBook(page);
      for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: 800 });
        await SCREENS[name]?.(page);
        expect(await invisibleFocus(page)).toEqual([]);
      }
    },
  );
}

test(
  "fixed pages fit phone and desktop widths with text and link layers",
  { tag: "@release" },
  async ({ page }) => {
    test.setTimeout(240_000);
    await seedIllustratedBook(page);
    for (const width of [360, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await openBook(page, "reader");
      await page
        .getByRole("button", { name: "Fixed pages", exact: true })
        .click();
      await expect(page.locator(".fixed-pdf")).toHaveAttribute(
        "data-artifact-key",
        /.+/,
        { timeout: 120_000 },
      );
      await expect(page.locator(".fixed-pdf .textLayer").first()).toBeVisible();
      await expect(
        page.locator(".fixed-pdf .annotationLayer").first(),
      ).toBeAttached();
      expect(await overflow(page)).toBeLessThanOrEqual(0);
      expect(await smallTargets(page)).toEqual([]);
      expect(await lowContrast(page)).toEqual([]);
      await page
        .getByRole("button", { name: "Scrolling reading", exact: true })
        .click();
    }
  },
);

test(
  "writing: every text field's edge has 3:1 contrast",
  { tag: "@release" },
  async ({ page }) => {
    await seedIllustratedBook(page);
    await SCREENS.writing?.(page);
    expect(await faintFieldEdges(page)).toEqual([]);
  },
);
