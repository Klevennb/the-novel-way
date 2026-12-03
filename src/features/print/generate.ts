import { z } from "zod";
import PrintWorker from "./renderer.worker?worker&inline";
import { printBookSchema, type PrintBook, type PrintArtifact } from "./model";
import { inspectPdf } from "./pdf-reader";

const response = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("success"), bytes: z.instanceof(ArrayBuffer) }),
  z.object({ kind: z.literal("error"), message: z.string() }),
]);

function render(
  worker: Worker,
  book: PrintBook,
  starts: Record<string, number>,
  signal?: AbortSignal,
): Promise<Uint8Array<ArrayBuffer>> {
  return new Promise((resolve, reject) => {
    const abort = () => {
      cleanup();
      reject(new DOMException("Print generation cancelled.", "AbortError"));
    };
    signal?.addEventListener("abort", abort, { once: true });
    const cleanup = () => signal?.removeEventListener("abort", abort);
    worker.onmessage = (event: MessageEvent<unknown>) => {
      cleanup();
      const result = response.safeParse(event.data);
      if (!result.success) reject(new Error("Invalid PDF worker response."));
      else if (result.data.kind === "error")
        reject(new Error(result.data.message));
      else resolve(new Uint8Array(result.data.bytes));
    };
    worker.onerror = (event) => {
      cleanup();
      reject(new Error(event.message));
    };
    if (signal?.aborted) abort();
    else worker.postMessage({ book, starts });
  });
}

export async function generatePdf(
  raw: unknown,
  signal?: AbortSignal,
): Promise<PrintArtifact> {
  const book = printBookSchema.parse(raw);
  const worker = new PrintWorker();
  const started = performance.now();
  let starts: Record<string, number> = {};
  try {
    for (let passes = 1; passes <= 3; passes++) {
      signal?.throwIfAborted();
      const bytes = await render(worker, book, starts, signal);
      const inspection = await inspectPdf(bytes, book);
      signal?.throwIfAborted();
      const next = Object.fromEntries(
        inspection.chapters.map((chapter) => [chapter.id, chapter.start]),
      );
      if (!book.contents || JSON.stringify(starts) === JSON.stringify(next))
        return {
          bytes,
          ...inspection,
          passes,
          elapsedMs: performance.now() - started,
        };
      starts = next;
    }
    throw new Error(
      "Contents pagination did not converge within three passes.",
    );
  } finally {
    worker.terminate();
  }
}
