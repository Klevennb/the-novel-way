import type { PrintSnapshot } from "../print";
import { setLiveText } from "../../shared/ui/live-text";
import { progressTable } from "./progress-render";
import {
  printPagesState,
  type PrintPageCounts,
  type PrintPagesState,
} from "./print-pages";

/**
 * The print side of progress. Implementations keep a print service supplied
 * with the saved book and print layout; progress only reads its snapshot.
 */
export interface PrintPagesPorts {
  snapshot(): PrintSnapshot;
  subscribe(listener: () => void): () => void;
  /** Re-read the saved book and print layout and request their PDF. */
  refresh(): Promise<void>;
  /** Ask again after a failure. */
  retry(): Promise<void>;
  dispose(): void;
}

const READ_ERROR =
  "Print pages could not read the saved book or print layout. Check browser storage and retry.";
const OPEN_ERROR =
  "Print page counting could not start. Reload the page to try again. Word counts and writing are unaffected.";

const span = (start: number, end: number) =>
  start === end ? `${start}` : `${start}–${end}`;
const pageRows = (counts: PrintPageCounts) => [
  ...(counts.frontMatterPages
    ? [
        [
          "Front matter",
          String(counts.frontMatterPages),
          span(1, counts.frontMatterPages),
        ],
      ]
    : []),
  ...counts.chapters.map((chapter) => [
    chapter.title,
    String(chapter.pages),
    span(chapter.start, chapter.end),
  ]),
  ["Total", String(counts.totalPages), span(1, counts.totalPages)],
];

function describe(state: PrintPagesState): string {
  switch (state.kind) {
    case "calculating":
      return "Calculating... Page counts appear when the book's PDF has been laid out with your print layout. Word counts and writing are available meanwhile.";
    case "current":
      return `Counted from the PDF of saved revision ${state.counts.revision} with the current print layout. Fixed-page reading and Download PDF use these same pages.`;
    case "out-of-date":
      return `Out of date: last-known estimated print pages from saved revision ${state.counts.revision}. The book or print layout changed; recalculating...`;
    case "failed":
      return state.counts
        ? `Out of date: last-known estimated print pages from saved revision ${state.counts.revision}.`
        : "No print page counts are available yet.";
  }
}

/** Render one state; pure apart from the DOM it is given. */
export function showPrintPages(root: HTMLElement, state: PrintPagesState) {
  const get = <T extends HTMLElement>(selector: string): T => {
    const item = root.querySelector<T>(selector);
    if (!item) throw new Error(`Print pages control missing: ${selector}`);
    return item;
  };
  const counts = state.kind === "calculating" ? undefined : state.counts;
  root.dataset.state = state.kind;
  get("h2").textContent =
    state.kind === "current" ? "Print pages" : "Estimated print pages";
  setLiveText(get(".pages-status"), describe(state));
  const error = get(".pages-error");
  error.hidden = state.kind !== "failed";
  setLiveText(
    error,
    state.kind === "failed"
      ? `Print page counts could not be calculated. ${state.message}`
      : "",
  );
  get(".pages-retry").hidden = state.kind !== "failed" || !state.retryable;
  const total = get(".pages-total");
  total.hidden = !counts;
  get(".pages-total dd").textContent = counts
    ? `${counts.totalPages}${state.kind === "current" ? "" : " (out of date)"}`
    : "";
  const tables = get(".pages-table");
  tables.hidden = !counts;
  tables.replaceChildren(
    ...(counts
      ? [
          progressTable(
            state.kind === "current"
              ? "Print pages by chapter"
              : `Print pages by chapter (out of date, saved revision ${counts.revision})`,
            ["Part", "Pages", "Page range"],
            pageRows(counts),
          ),
        ]
      : []),
  );
}

/**
 * Print page counts beside word counts. Counting runs away from writing:
 * opening, generating or failing never blocks or changes the word report.
 */
export function mountPrintPages(
  root: HTMLElement,
  open: () => Promise<PrintPagesPorts>,
) {
  root.innerHTML = `<h2></h2><p class="pages-status" role="status"></p><p class="pages-error" role="alert" hidden></p><button class="pages-retry" type="button" hidden>Retry page counts</button><dl class="pages-total" hidden><dt>Total print pages</dt><dd></dd></dl><div class="pages-table progress-table" tabindex="0" role="region" aria-label="Print pages by chapter" hidden></div><p>Pages follow the <a href="/print.html">print layout settings</a>: trim size, fonts, margins, spacing, pictures and front matter. Changing them never changes manuscript text.</p>`;
  let ports: PrintPagesPorts | undefined;
  let openError = false;
  let readError: string | undefined;
  let revision: number | undefined;
  let stop: (() => void) | undefined;
  let disposed = false;
  const render = () => {
    if (disposed) return;
    showPrintPages(
      root,
      ports
        ? printPagesState(ports.snapshot(), revision, readError)
        : openError
          ? { kind: "failed", message: OPEN_ERROR, retryable: false }
          : { kind: "calculating" },
    );
  };
  const opening = open().then(
    (opened) => {
      if (disposed) {
        opened.dispose();
        return;
      }
      ports = opened;
      stop = opened.subscribe(render);
    },
    (error: unknown) => {
      console.error(
        "Print page counting could not start",
        error instanceof Error ? error.name : "Unknown error",
      );
      openError = true;
      render();
    },
  );
  const read = async (action: (ports: PrintPagesPorts) => Promise<void>) => {
    await opening;
    if (!ports || disposed) return;
    try {
      await action(ports);
      readError = undefined;
    } catch (error) {
      console.error(
        "Print pages could not read saved inputs",
        error instanceof Error ? error.name : "Unknown error",
      );
      readError = READ_ERROR;
    }
    render();
  };
  root.querySelector(".pages-retry")?.addEventListener("click", () => {
    void read((ports) => ports.retry());
  });
  render();
  return {
    /** Follow saved changes; `saved` is the revision whose words are shown. */
    refresh(saved: number | undefined): Promise<void> {
      revision = saved;
      render();
      return read((ports) => ports.refresh());
    },
    dispose() {
      disposed = true;
      stop?.();
      ports?.dispose();
    },
  };
}
