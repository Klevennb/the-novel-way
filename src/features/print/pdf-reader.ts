import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import PdfWorker from "pdfjs-dist/build/pdf.worker.mjs?worker&inline";
import { z } from "zod";
import { chapterRanges } from "./artifact";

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
  chapters: readonly { id: string; title: string }[],
  diagnostics = false,
) {
  const reader = await openPdf(bytes);
  try {
    const starts: { id: string; title: string; start: number }[] = [];
    for (const { id, title } of chapters) {
      const destination: unknown = await reader.document.getDestination(id);
      if (!Array.isArray(destination))
        throw new Error("A chapter destination is missing.");
      const reference = pageReference.parse(destination[0]);
      starts.push({
        id,
        title,
        start: (await reader.document.getPageIndex(reference)) + 1,
      });
    }
    const ranges = chapterRanges(starts, reader.document.numPages);
    const totalPages = reader.document.numPages;
    if (!diagnostics) return { totalPages, ...ranges };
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
      totalPages,
      ...ranges,
      diagnostics: { text: texts.join("\n"), tagged, contentLinks },
    };
  } finally {
    await reader.close();
  }
}
