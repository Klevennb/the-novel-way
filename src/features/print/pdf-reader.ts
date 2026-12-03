import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import PdfWorker from "pdfjs-dist/build/pdf.worker.mjs?worker&inline";
import { z } from "zod";
import type { PrintBook, ChapterPages } from "./model";

const pageReference = z.object({ num: z.number(), gen: z.number() });

export async function openPdf(bytes: Uint8Array<ArrayBuffer>) {
  const worker = new PdfWorker();
  GlobalWorkerOptions.workerPort = worker;
  const loading = getDocument({ data: bytes.slice() });
  try {
    const document = await loading.promise;
    return {
      document,
      close: async () => {
        try {
          await loading.destroy();
        } finally {
          worker.terminate();
        }
      },
    };
  } catch (error) {
    try {
      await loading.destroy();
    } finally {
      worker.terminate();
    }
    throw error;
  }
}

export async function inspectPdf(
  bytes: Uint8Array<ArrayBuffer>,
  book: PrintBook,
) {
  const reader = await openPdf(bytes);
  try {
    const chapters: ChapterPages[] = [];
    for (const chapter of book.chapters) {
      const destination: unknown = await reader.document.getDestination(
        chapter.id,
      );
      if (!Array.isArray(destination))
        throw new Error("A chapter destination is missing.");
      const reference = pageReference.parse(destination[0]);
      chapters.push({
        id: chapter.id,
        start: (await reader.document.getPageIndex(reference)) + 1,
        end: reader.document.numPages,
      });
    }
    chapters.forEach((chapter, index) => {
      const next = chapters[index + 1];
      if (next) chapter.end = next.start - 1;
    });
    const texts: string[] = [];
    let contentLinks = 0;
    for (let number = 1; number <= reader.document.numPages; number++) {
      const page = await reader.document.getPage(number);
      const content = await page.getTextContent();
      texts.push(
        content.items.map((item) => ("str" in item ? item.str : "")).join(" "),
      );
      const annotations: unknown[] = await page.getAnnotations();
      contentLinks += annotations.filter(
        (item) =>
          z.object({ subtype: z.literal("Link") }).safeParse(item).success,
      ).length;
      page.cleanup();
    }
    const first = await reader.document.getPage(1);
    const tagged = (await first.getStructTree()) !== null;
    return {
      totalPages: reader.document.numPages,
      frontMatterPages: (chapters[0]?.start ?? 1) - 1,
      chapters,
      text: texts.join("\n"),
      tagged,
      contentLinks,
    };
  } finally {
    await reader.close();
  }
}
