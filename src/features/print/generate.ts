import { z } from "zod";
import PrintWorker from "./renderer.worker?worker&inline";
import { printInputSchema, printKey, type PrintInput } from "./print-input";
import type { PrintArtifact } from "./artifact";
import { inspectPdf } from "./pdf-reader";
import type { PrintStage } from "./print-service";

/** Contents page numbers must settle within this many layout passes. */
export const MAX_PRINT_PASSES = 3;

export interface GenerateOptions {
  signal?: AbortSignal;
  progress?(progress: PrintStage): void;
  /** Also read every page's text and links back, for verification. */
  diagnostics?: boolean;
}

const response = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("success"), bytes: z.instanceof(ArrayBuffer) }),
  z.object({ kind: z.literal("error"), message: z.string() }),
]);
const cancelled = () =>
  new DOMException("Print generation cancelled.", "AbortError");

function render(
  worker: Worker,
  input: PrintInput,
  starts: Record<string, number>,
  signal?: AbortSignal,
): Promise<Uint8Array<ArrayBuffer>> {
  return new Promise((resolve, reject) => {
    const abort = () => {
      cleanup();
      reject(cancelled());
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
      reject(new Error(event.message || "The PDF worker stopped."));
    };
    if (signal?.aborted) abort();
    else worker.postMessage({ input, starts });
  });
}

/**
 * Make one PDF in a dedicated worker, off the page's main thread, then read
 * its page facts back from the bytes. Contents page numbers come from the
 * previous pass, so passes repeat until chapter starts stop moving. Aborting
 * terminates the worker at once; nothing is returned for an aborted run.
 */
export async function generatePdf(
  raw: unknown,
  options: GenerateOptions = {},
): Promise<PrintArtifact> {
  const { signal, progress, diagnostics = false } = options;
  const input = printInputSchema.parse(raw);
  const key = await printKey(input);
  const worker = new PrintWorker();
  const started = performance.now();
  let starts: Record<string, number> = {};
  try {
    for (let pass = 1; pass <= MAX_PRINT_PASSES; pass++) {
      signal?.throwIfAborted();
      progress?.({ stage: "laying-out", pass });
      const bytes = await render(worker, input, starts, signal);
      progress?.({ stage: "checking", pass });
      const inspection = await inspectPdf(
        bytes,
        input.manuscript.chapters,
        diagnostics,
      );
      signal?.throwIfAborted();
      const next = Object.fromEntries(
        inspection.chapters.map((chapter) => [chapter.id, chapter.start]),
      );
      if (
        !input.frontMatter.contents ||
        JSON.stringify(starts) === JSON.stringify(next)
      )
        return {
          key,
          bytes,
          ...inspection,
          passes: pass,
          elapsedMs: performance.now() - started,
        };
      starts = next;
    }
    throw new Error(
      "Contents page numbers did not settle within three passes, so no PDF was made.",
    );
  } finally {
    worker.terminate();
  }
}
