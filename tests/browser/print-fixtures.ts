import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { expect } from "./fixtures";

export interface PdfPage {
  width: number;
  height: number;
  text: string;
  /** Text items with their baseline position and width, in PDF points. */
  items: { str: string; x: number; y: number; width: number }[];
  /** Painted images: their box in PDF points (origin bottom left). */
  images: { x: number; y: number; width: number; height: number }[];
  /** The named destination of each internal link on the page. */
  links: string[];
}
export interface PdfFacts {
  pages: PdfPage[];
  /** Each chapter destination's 1-based page. */
  destinations: Record<string, number>;
  metadata: string;
}

/** Read a PDF's pages, text, images and destinations with PDF.js. */
export async function inspectPdf(
  page: Page,
  bytes: Buffer,
  chapterIds: string[],
): Promise<PdfFacts> {
  return page.evaluate(
    async ({ data, chapterIds, OPS }) => {
      const readerPath = "/src/features/print/pdf-reader.ts";
      const { openPdf }: typeof import("../../src/features/print/pdf-reader") =
        await import(readerPath);
      const namesPath = "/src/features/print/content.ts";
      const { chapterDestination } = await import(namesPath);
      const reader = await openPdf(new Uint8Array(data));
      try {
        const { document } = reader;
        const pages = [];
        for (let number = 1; number <= document.numPages; number++) {
          const pdfPage = await document.getPage(number);
          const [, , width = 0, height = 0] = pdfPage.view;
          const content = await pdfPage.getTextContent();
          const items = content.items.flatMap((item) =>
            "str" in item && item.str.trim()
              ? [
                  {
                    str: item.str,
                    x: item.transform[4] as number,
                    y: item.transform[5] as number,
                    width: item.width,
                  },
                ]
              : [],
          );
          // Follow the transformation matrix to each painted image.
          const operators = await pdfPage.getOperatorList();
          type Matrix = [number, number, number, number, number, number];
          let matrix: Matrix = [1, 0, 0, 1, 0, 0];
          const stack: Matrix[] = [];
          const images: PdfPage["images"] = [];
          operators.fnArray.forEach((fn, index) => {
            const args = operators.argsArray[index] as number[];
            if (fn === OPS.save) stack.push([...matrix]);
            else if (fn === OPS.restore) matrix = stack.pop() ?? matrix;
            else if (fn === OPS.transform) {
              const [a, b, c, d, e, f] = args as Matrix;
              const [A, B, C, D, E, F] = matrix;
              matrix = [
                a * A + b * C,
                a * B + b * D,
                c * A + d * C,
                c * B + d * D,
                e * A + f * C + E,
                e * B + f * D + F,
              ];
            } else if (fn === OPS.paintImageXObject) {
              const [A, , , D, E, F] = matrix;
              images.push({
                x: E,
                y: F + Math.min(0, D),
                width: Math.abs(A),
                height: Math.abs(D),
              });
            }
          });
          const annotations: unknown[] = await pdfPage.getAnnotations();
          const links = annotations.flatMap((annotation) => {
            const { subtype, dest } = annotation as {
              subtype?: unknown;
              dest?: unknown;
            };
            return subtype === "Link" && dest !== undefined
              ? [
                  typeof dest === "string"
                    ? (chapterIds.find(
                        (id) => chapterDestination(id) === dest,
                      ) ?? dest)
                    : JSON.stringify(dest),
                ]
              : [];
          });
          pages.push({
            width,
            height,
            text: items.map((item) => item.str).join(" "),
            items,
            images,
            links,
          });
          pdfPage.cleanup();
        }
        const destinations: Record<string, number> = {};
        for (const id of chapterIds) {
          const destination = await document.getDestination(
            chapterDestination(id),
          );
          if (destination?.[0] && typeof destination[0] === "object")
            destinations[id] =
              (await document.getPageIndex(
                destination[0] as { num: number; gen: number },
              )) + 1;
        }
        const metadata = JSON.stringify(await document.getMetadata());
        return { pages, destinations, metadata };
      } finally {
        await reader.close();
      }
    },
    {
      data: [...bytes],
      chapterIds,
      // PDF.js operator codes, read on the Node side of the test.
      OPS: {
        save: OPS.save,
        restore: OPS.restore,
        transform: OPS.transform,
        paintImageXObject: OPS.paintImageXObject,
      },
    },
  );
}

/** Wait for the current PDF, download it, and return its exact bytes. */
export async function downloadCurrentPdf(page: Page): Promise<{
  bytes: Buffer;
  fileName: string;
}> {
  const button = page.getByRole("button", {
    name: "Download PDF",
    exact: true,
  });
  await expect(button).toBeEnabled({ timeout: 90_000 });
  const downloading = page.waitForEvent("download");
  await button.click();
  const download = await downloading;
  const path = await download.path();
  if (!path) throw new Error("The PDF download is unavailable.");
  return {
    bytes: await readFile(path),
    fileName: download.suggestedFilename(),
  };
}

/** The PDF status line. */
export const printStatus = (page: Page) => page.locator(".print-activity");

/** The page-range table as [part, pages, count] rows. */
export const rangeRows = (page: Page) =>
  page
    .locator(".print-ranges tbody tr")
    .evaluateAll((rows) =>
      rows.map((row) =>
        [...row.children].map((cell) => cell.textContent ?? ""),
      ),
    );

/** Latin-1 view of PDF bytes, for checking uncompressed font names. */
export const pdfSource = (bytes: Buffer) => bytes.toString("latin1");

/** Render one PDF page with PDF.js, as PNG bytes, to inspect its layout. */
export async function renderPdfPage(
  page: Page,
  bytes: Buffer,
  number: number,
): Promise<Buffer> {
  const url = await page.evaluate(
    async ({ data, number }) => {
      const readerPath = "/src/features/print/pdf-reader.ts";
      const { openPdf }: typeof import("../../src/features/print/pdf-reader") =
        await import(readerPath);
      const reader = await openPdf(new Uint8Array(data));
      try {
        const pdfPage = await reader.document.getPage(number);
        const viewport = pdfPage.getViewport({ scale: 1.5 });
        const canvas = document.createElement("canvas");
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        await pdfPage.render({ canvas, viewport }).promise;
        return canvas.toDataURL("image/png");
      } finally {
        await reader.close();
      }
    },
    { data: [...bytes], number },
  );
  return Buffer.from(url.split(",")[1] ?? "", "base64");
}
