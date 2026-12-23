import { z } from "zod";
import PrintWorker from "./renderer.worker?worker&inline";
import { printInputSchema, printKey, type PrintInput } from "./print-input";
import type { ChapterPages, PrintArtifact } from "./artifact";
import { inspectPdf } from "./pdf-reader";
import type { PrintStage } from "./print-service";
import { checkFrontMatter, settleLayout, type PassInput } from "./print-passes";
import {
  emptyNotePlan,
  planNotes,
  type MarkerPlace,
  type PlanFacts,
} from "./note-plan";
import { noteDestination } from "./print-destinations";
import { printGeometry } from "./print-layout";

export interface GenerateOptions {
  signal?: AbortSignal;
  progress?(progress: PrintStage): void;
  /** Also read every page's text and links back, for verification. */
  diagnostics?: boolean;
  /**
   * The layout pass budget; lowered only to verify non-convergence. The
   * default allows more passes when the book has markers.
   */
  maxPasses?: number;
}

const response = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("success"),
    bytes: z.instanceof(ArrayBuffer),
    /** How many printed lines each entry takes, by entry key. */
    lines: z.record(z.string(), z.number().int().positive()),
  }),
  z.object({ kind: z.literal("error"), message: z.string() }),
]);
const cancelled = () =>
  new DOMException("Print generation cancelled.", "AbortError");

function render(
  worker: Worker,
  input: PrintInput,
  printed: PassInput,
  signal?: AbortSignal,
): Promise<{ bytes: Uint8Array<ArrayBuffer>; lines: Record<string, number> }> {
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
      else
        resolve({
          bytes: new Uint8Array(result.data.bytes),
          lines: result.data.lines,
        });
    };
    worker.onerror = (event) => {
      cleanup();
      reject(new Error(event.message || "The PDF worker stopped."));
    };
    if (signal?.aborted) abort();
    else worker.postMessage({ input, ...printed });
  });
}

/**
 * What the planner needs from one pass, with each marker's page counted
 * within its chapter, as plans are.
 */
function planFacts(
  pages: readonly ChapterPages[],
  chapters: PrintInput["manuscript"]["chapters"],
  markers: Readonly<Record<string, MarkerPlace>>,
  lines: Readonly<Record<string, number>>,
): PlanFacts {
  const relative: Record<string, MarkerPlace> = {};
  const planned = pages.map((range, index) => {
    const keys = (chapters[index]?.notes ?? []).map((note) =>
      noteDestination(range.id, note.id),
    );
    for (const key of keys) {
      const place = markers[key];
      if (place && place.page >= range.start && place.page <= range.end)
        relative[key] = { ...place, page: place.page - range.start + 1 };
    }
    return { id: range.id, notes: keys, pages: range.end - range.start + 1 };
  });
  return { chapters: planned, markers: relative, lines };
}

/**
 * Make one PDF in a dedicated worker, off the page's main thread, then read
 * its page facts back from the bytes. Contents page numbers and the places
 * of footnote and citation entries come from the previous pass, so passes
 * repeat until neither changes. Aborting terminates the worker at once;
 * nothing is returned for an aborted run.
 */
export async function generatePdf(
  raw: unknown,
  options: GenerateOptions = {},
): Promise<PrintArtifact> {
  const { signal, progress, diagnostics = false, maxPasses } = options;
  const input = printInputSchema.parse(raw);
  const key = await printKey(input);
  const { frontMatter } = input.layout;
  const geometry = printGeometry(input.layout);
  const { chapters } = input.manuscript;
  const notes = chapters.some((chapter) => chapter.notes?.length);
  const worker = new PrintWorker();
  const started = performance.now();
  try {
    const { result, passes } = await settleLayout(
      { contents: frontMatter.contents, notes },
      async (printed, pass) => {
        signal?.throwIfAborted();
        progress?.({ stage: "laying-out", pass });
        const { bytes, lines } = await render(worker, input, printed, signal);
        progress?.({ stage: "checking", pass });
        const { markers, ...inspection } = await inspectPdf(
          bytes,
          chapters,
          diagnostics,
          notes,
        );
        signal?.throwIfAborted();
        const starts = Object.fromEntries(
          inspection.chapters.map((chapter) => [chapter.id, chapter.start]),
        );
        const plan = notes
          ? planNotes(
              planFacts(inspection.chapters, chapters, markers, lines),
              printed.plan,
              geometry,
            )
          : emptyNotePlan();
        return { bytes, inspection, starts, plan };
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
