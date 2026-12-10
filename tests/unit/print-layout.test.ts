import { describe, expect, test } from "vitest";
import {
  copyPrintLayout,
  defaultPrintLayout,
  openPrintLayout,
  pictureSize,
  printGeometry,
  printLayoutSchema,
  trimSizes,
  type PrintLayout,
  type TrimSize,
} from "../../src/features/print/print-layout";

const trims = Object.keys(trimSizes) as TrimSize[];
const extremes: PrintLayout[] = trims.flatMap((trim) =>
  [0.5, 1.5].map((margin) => ({
    ...defaultPrintLayout,
    trim,
    marginVertical: margin,
    marginHorizontal: margin,
    fontSize: 14,
    lineHeight: 2,
  })),
);

describe("print layout", () => {
  test("starts from the plan's recommended 6 × 9 in layout", () => {
    expect(defaultPrintLayout).toMatchObject({
      trim: "6x9",
      font: "serif",
      fontSize: 11,
      lineHeight: 1.35,
      marginVertical: 0.75,
      marginHorizontal: 0.75,
    });
    const geometry = printGeometry(defaultPrintLayout);
    expect(geometry.page).toEqual({ width: 432, height: 648 });
    expect(geometry.margin).toEqual({ vertical: 54, horizontal: 54 });
    expect(geometry.text).toEqual({ width: 324, height: 540 });
  });

  test("refuses values outside the supported ranges and unknown fields", () => {
    const invalid: unknown[] = [
      { ...defaultPrintLayout, trim: "7x10" },
      { ...defaultPrintLayout, font: "mono" },
      { ...defaultPrintLayout, fontSize: 8.5 },
      { ...defaultPrintLayout, fontSize: 14.5 },
      { ...defaultPrintLayout, lineHeight: 0.9 },
      { ...defaultPrintLayout, marginVertical: 0.4 },
      { ...defaultPrintLayout, marginHorizontal: 1.6 },
      { ...defaultPrintLayout, indent: -1 },
      { ...defaultPrintLayout, paragraphSpacing: 2.5 },
      { ...defaultPrintLayout, pictureWidths: { small: 19, medium: 60 } },
      { ...defaultPrintLayout, pictureWidths: { small: 50, medium: 101 } },
      { ...defaultPrintLayout, pictureWidths: { small: 30.5, medium: 60 } },
      { ...defaultPrintLayout, pictureWidths: { small: 70, medium: 60 } },
      { ...defaultPrintLayout, titlePage: true },
      { ...defaultPrintLayout, frontMatter: { titlePage: true } },
      {
        ...defaultPrintLayout,
        frontMatter: { titlePage: true, contents: "yes" },
      },
      {
        ...defaultPrintLayout,
        frontMatter: { titlePage: true, contents: true, dedication: true },
      },
    ];
    for (const layout of invalid)
      expect(printLayoutSchema.safeParse(layout).success).toBe(false);
    expect(printLayoutSchema.parse(defaultPrintLayout)).toEqual(
      defaultPrintLayout,
    );
  });

  test("offers no front matter by default and reads earlier layouts as none", () => {
    expect(defaultPrintLayout.frontMatter).toEqual({
      titlePage: false,
      contents: false,
    });
    // A layout stored before front matter was offered.
    const { frontMatter, ...earlier } = defaultPrintLayout;
    void frontMatter;
    const opened = openPrintLayout({ ...earlier, trim: "a5" });
    expect(opened).toEqual({
      kind: "stored",
      layout: { ...defaultPrintLayout, trim: "a5" },
    });
    const again = openPrintLayout(earlier);
    again.layout.frontMatter.titlePage = true;
    expect(openPrintLayout(earlier).layout.frontMatter.titlePage).toBe(false);
  });

  test("keeps the page number inside the bottom margin on every page size", () => {
    for (const layout of extremes) {
      const geometry = printGeometry(layout);
      const textBottom = geometry.page.height - geometry.margin.vertical;
      expect(geometry.footer.top).toBeGreaterThanOrEqual(textBottom);
      expect(geometry.footer.top + geometry.footer.height).toBeLessThanOrEqual(
        geometry.page.height,
      );
      expect(geometry.text.width).toBeGreaterThan(100);
      expect(geometry.text.height).toBeGreaterThan(300);
    }
  });

  test("sizes pictures by width choice without distortion or overflow", () => {
    const sources = [
      { width: 80, height: 800 },
      { width: 4000, height: 300 },
      { width: 10, height: 10 },
      { width: 1600, height: 1200 },
    ];
    for (const layout of extremes)
      for (const source of sources)
        for (const choice of ["small", "medium", "full"] as const) {
          const geometry = printGeometry(layout);
          const size = pictureSize(layout, choice, source);
          expect(size.width / size.height).toBeCloseTo(
            source.width / source.height,
            9,
          );
          expect(size.width).toBeLessThanOrEqual(geometry.text.width + 1e-9);
          expect(size.height).toBeLessThanOrEqual(
            geometry.maxPictureHeight + 1e-9,
          );
          expect(geometry.maxPictureHeight).toBeLessThan(geometry.text.height);
        }
    const wide = { width: 1000, height: 100 };
    const text = printGeometry(defaultPrintLayout).text.width;
    expect(pictureSize(defaultPrintLayout, "full", wide).width).toBeCloseTo(
      text,
    );
    expect(pictureSize(defaultPrintLayout, "medium", wide).width).toBeCloseTo(
      text * 0.65,
    );
    expect(pictureSize(defaultPrintLayout, "small", wide).width).toBeCloseTo(
      text * 0.35,
    );
  });

  test("opens stored layout, defaults or unreadable layout explicitly", () => {
    expect(openPrintLayout(undefined)).toEqual({
      kind: "default",
      layout: defaultPrintLayout,
    });
    const stored = { ...defaultPrintLayout, trim: "a5" };
    expect(openPrintLayout(stored)).toEqual({ kind: "stored", layout: stored });
    expect(openPrintLayout({ trim: "a5" })).toEqual({
      kind: "unreadable",
      layout: defaultPrintLayout,
    });
    const withFront: PrintLayout = {
      ...defaultPrintLayout,
      frontMatter: { titlePage: true, contents: true },
    };
    expect(openPrintLayout(withFront)).toEqual({
      kind: "stored",
      layout: withFront,
    });
    const copy = copyPrintLayout(defaultPrintLayout);
    copy.frontMatter.contents = true;
    expect(defaultPrintLayout.frontMatter.contents).toBe(false);
    copy.pictureWidths.small = 20;
    expect(defaultPrintLayout.pictureWidths.small).toBe(35);
    const opened = openPrintLayout(null);
    opened.layout.pictureWidths.medium = 99;
    expect(defaultPrintLayout.pictureWidths.medium).toBe(65);
  });
});
