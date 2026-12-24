import { chapterDestination } from "./print-destinations";
import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import PdfWorker from "pdfjs-dist/build/pdf.worker.mjs?worker&inline";
import { z } from "zod";
import { chapterRanges } from "./artifact";
import type { MarkerPlace } from "./note-plan";

const pageReference = z.object({ num: z.number(), gen: z.number() });
const noteLink = z.object({
  subtype: z.literal("Link"),
  dest: z.string().startsWith("note:"),
  rect: z.tuple([z.number(), z.number(), z.number(), z.number()]),
});
type PdfDocument = Awaited<ReturnType<typeof openPdf>>["document"];

/**
 * Where each marker printed, from its link to its entry: the page, and the
 * top left of the link's box measured from the page's top left corner.
 */
async function markerPlaces(
  document: PdfDocument,
): Promise<Record<string, MarkerPlace>> {
  const places: Record<string, MarkerPlace> = {};
  for (let number = 1; number <= document.numPages; number++) {
    const page = await document.getPage(number);
    const [, , , height = 0] = page.view;
    const annotations: unknown[] = await page.getAnnotations();
    for (const annotation of annotations) {
      const link = noteLink.safeParse(annotation);
      if (!link.success || link.data.dest in places) continue;
      const [x, , , top] = link.data.rect;
      places[link.data.dest] = { page: number, x, top: height - top };
    }
    page.cleanup();
  }
  return places;
}

export async function openPdf(
  bytes: Uint8Array<ArrayBuffer>,
  signal?: AbortSignal,
) {
  signal?.throwIfAborted();
  const worker = new PdfWorker();
  GlobalWorkerOptions.workerPort = worker;
  const loading = getDocument({ data: bytes.slice() });
  let closing: Promise<void> | undefined;
  const close = (): Promise<void> => {
    signal?.removeEventListener("abort", abort);
    return (closing ??= loading.destroy().finally(() => worker.terminate()));
  };
  let rejectAbort: (reason: unknown) => void = () => {};
  const aborted = new Promise<never>((_resolve, reject) => {
    rejectAbort = reject;
  });
  const abort = () => {
    rejectAbort(
      signal?.reason ?? new DOMException("PDF loading cancelled", "AbortError"),
    );
    void close().catch((error: unknown) =>
      console.error("Cancelled PDF could not be closed", error),
    );
  };
  signal?.addEventListener("abort", abort, { once: true });
  if (signal?.aborted) abort();
  try {
    const document = await Promise.race([loading.promise, aborted]);
    return { document, close };
  } catch (error) {
    await close();
    throw error;
  }
}

export async function inspectPdf(
  bytes: Uint8Array<ArrayBuffer>,
  chapters: readonly { id: string; title: string }[],
  diagnostics = false,
  markers = false,
) {
  const reader = await openPdf(bytes);
  try {
    const starts: { id: string; title: string; start: number }[] = [];
    for (const { id, title } of chapters) {
      const destination: unknown = await reader.document.getDestination(
        chapterDestination(id),
      );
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
    const places = markers ? await markerPlaces(reader.document) : {};
    if (!diagnostics) return { totalPages, ...ranges, markers: places };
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
      markers: places,
      diagnostics: { text: texts.join("\n"), tagged, contentLinks },
    };
  } finally {
    await reader.close();
  }
}
