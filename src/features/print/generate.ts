import { z } from "zod";
import PrintWorker from "./renderer.worker?worker&inline";
import { printInputSchema, printKey, type PrintInput } from "./print-input";
import type { PrintArtifact } from "./artifact";
import { inspectPdf } from "./pdf-reader";
import type { PrintStage } from "./print-service";
import {
  checkFrontMatter,
  settlePages,
  MAX_PRINT_PASSES,
  type ChapterStarts,
} from "./print-passes";

export interface GenerateOptions {
  signal?: AbortSignal;
  progress?(progress: PrintStage): void;
  /** Also read every page's text and links back, for verification. */
  diagnostics?: boolean;
  /** The layout pass budget; lowered only to verify non-convergence. */
  maxPasses?: number;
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
  starts: ChapterStarts,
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
  const {
    signal,
    progress,
    diagnostics = false,
    maxPasses = MAX_PRINT_PASSES,
  } = options;
  const input = printInputSchema.parse(raw);
  const key = await printKey(input);
  const { frontMatter } = input.layout;
  const worker = new PrintWorker();
  const started = performance.now();
  try {
    const { result, passes } = await settlePages(
      frontMatter.contents,
      async (printed, pass) => {
        signal?.throwIfAborted();
        progress?.({ stage: "laying-out", pass });
        const bytes = await render(worker, input, printed, signal);
        progress?.({ stage: "checking", pass });
        const inspection = await inspectPdf(
          bytes,
          input.manuscript.chapters,
          diagnostics,
        );
        signal?.throwIfAborted();
        const starts = Object.fromEntries(
          inspection.chapters.map((chapter) => [chapter.id, chapter.start]),
        );
        return { bytes, inspection, starts };
      },
      maxPasses,
    );
    checkFrontMatter(frontMatter, result.inspection.frontMatterPages);
    return {
      key,
      bytes: result.bytes,
      ...result.inspection,
      passes,
      elapsedMs: performance.now() - started,
    };
  } finally {
    worker.terminate();
  }
}
