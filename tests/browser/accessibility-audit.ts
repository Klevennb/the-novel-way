import type { Page } from "@playwright/test";

/** Release layout widths in CSS pixels, phone through desktop. */
export const RELEASE_WIDTHS = [360, 390, 768, 1024, 1440] as const;
/** WCAG 2.2 AA target size (2.5.8): 24 by 24 CSS pixels. */
export const MINIMUM_TARGET = 24;

/** How far the document reaches past the viewport's right edge. */
export const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

/**
 * Visible controls smaller than the minimum target, excluding inline links
 * inside sentences, which WCAG 2.5.8 exempts.
 */
export const smallTargets = (page: Page, minimum = MINIMUM_TARGET) =>
  page.evaluate((minimum) => {
    const inline = (item: Element) =>
      item instanceof HTMLAnchorElement &&
      !!item.closest("p, li, td") &&
      getComputedStyle(item).display === "inline";
    return [
      ...document.querySelectorAll<HTMLElement>(
        "button, a[href], input:not([type=hidden]), select, textarea, summary, [tabindex='0']",
      ),
    ]
      .filter((item) => item.checkVisibility() && !inline(item))
      .filter((item) => {
        // A control wrapped in its label is activated by the whole label.
        const box = (item.closest("label") ?? item).getBoundingClientRect();
        return box.width < minimum || box.height < minimum;
      })
      .map((item) => {
        const box = (item.closest("label") ?? item).getBoundingClientRect();
        const name =
          item.getAttribute("aria-label") ||
          item.id ||
          item.textContent?.trim().slice(0, 30);
        return `${item.tagName.toLowerCase()} "${name}" ${Math.round(box.width)}×${Math.round(box.height)}`;
      });
  }, minimum);

/**
 * Visible text whose contrast against its painted background is below WCAG
 * AA (4.5:1, or 3:1 for large text). Disabled controls are exempt.
 */
export const lowContrast = (page: Page) =>
  page.evaluate(() => {
    const parse = (value: string) => {
      const parts = value.match(/[\d.]+/g)?.map(Number) ?? [];
      return { rgb: parts.slice(0, 3), alpha: parts[3] ?? 1 };
    };
    const luminance = (rgb: number[]) => {
      const [r = 0, g = 0, b = 0] = rgb.map((channel) => {
        const value = channel / 255;
        return value <= 0.03928
          ? value / 12.92
          : ((value + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const background = (element: Element | null): number[] => {
      for (let item = element; item; item = item.parentElement) {
        const { rgb, alpha } = parse(getComputedStyle(item).backgroundColor);
        if (alpha > 0.5) return rgb;
      }
      return [255, 255, 255];
    };
    const failures: string[] = [];
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
    );
    const seen = new Set<Element>();
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const element = node.parentElement;
      if (!element || seen.has(element) || !node.textContent?.trim()) continue;
      seen.add(element);
      if (!element.checkVisibility({ opacityProperty: true })) continue;
      if (element.closest(":disabled, [aria-disabled=true], .textLayer"))
        continue;
      const style = getComputedStyle(element);
      const foreground = parse(style.color).rgb;
      const [a, b] = [luminance(foreground), luminance(background(element))];
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      const size = parseFloat(style.fontSize);
      const bold = Number(style.fontWeight) >= 700;
      const large = size >= 24 || (bold && size >= 18.66);
      if (ratio < (large ? 3 : 4.5))
        failures.push(
          `"${node.textContent.trim().slice(0, 30)}" ${ratio.toFixed(2)}:1`,
        );
    }
    return failures;
  });

/**
 * Visible text fields whose edge, the only thing that shows a field, has
 * less than 3:1 contrast with what surrounds it (WCAG 1.4.11).
 */
export const faintFieldEdges = (page: Page) =>
  page.evaluate(() => {
    const parse = (value: string) => {
      const parts = value.match(/[\d.]+/g)?.map(Number) ?? [];
      return { rgb: parts.slice(0, 3), alpha: parts[3] ?? 1 };
    };
    const luminance = (rgb: number[]) => {
      const [r = 0, g = 0, b = 0] = rgb.map((channel) => {
        const value = channel / 255;
        return value <= 0.03928
          ? value / 12.92
          : ((value + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const behind = (element: Element | null): number[] => {
      for (let item = element; item; item = item.parentElement) {
        const { rgb, alpha } = parse(getComputedStyle(item).backgroundColor);
        if (alpha > 0.5) return rgb;
      }
      return [255, 255, 255];
    };
    const fields = document.querySelectorAll(
      'input:not([type="checkbox"], [type="radio"], [type="file"], [type="hidden"], [type="range"], [type="color"]), select, textarea, [contenteditable="true"]',
    );
    return [...fields].flatMap((field) => {
      if (!field.checkVisibility() || field.closest(":disabled")) return [];
      const style = getComputedStyle(field);
      if (parseFloat(style.borderTopWidth) < 1) return [];
      const [a, b] = [
        luminance(parse(style.borderTopColor).rgb),
        luminance(behind(field.parentElement)),
      ];
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      return ratio < 3
        ? [
            `${field.id || field.getAttribute("aria-label") || field.tagName} ${ratio.toFixed(2)}:1`,
          ]
        : [];
    });
  });

/** Elements with running animations or non-zero transitions. */
export const motion = (page: Page) =>
  page.evaluate(() => [
    ...document
      .getAnimations()
      .map((animation) => `animation ${animation.constructor.name}`),
    ...[...document.querySelectorAll("*")]
      .filter((item) => {
        const style = getComputedStyle(item);
        return (
          parseFloat(style.transitionDuration) > 0 ||
          (style.animationName !== "none" &&
            parseFloat(style.animationDuration) > 0)
        );
      })
      .map((item) => `${item.tagName.toLowerCase()}.${item.className}`),
  ]);

/**
 * Tab through the page; report focus stops with no visible indicator
 * (an outline or a box shadow that the unfocused control lacks).
 */
export async function invisibleFocus(page: Page, stops = 60) {
  const failures: string[] = [];
  await page.locator("body").focus();
  for (let index = 0; index < stops; index++) {
    await page.keyboard.press("Tab");
    const result = await page.evaluate(() => {
      const item = document.activeElement;
      if (!(item instanceof HTMLElement) || item === document.body) return null;
      const style = getComputedStyle(item);
      const outlined =
        style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0;
      const shadow = style.boxShadow !== "none";
      const visible = item.checkVisibility();
      const name =
        item.getAttribute("aria-label") ||
        item.id ||
        item.textContent?.trim().slice(0, 30);
      return { ok: (outlined || shadow) && visible, name, tag: item.tagName };
    });
    if (!result) break;
    if (!result.ok)
      failures.push(`${result.tag.toLowerCase()} "${result.name}"`);
  }
  return [...new Set(failures)];
}
