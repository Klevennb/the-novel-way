import { pageCount } from "./artifact";
import { setLiveText } from "../../shared/ui/live-text";
import { mountPrintLayoutView } from "./print-layout-view";
import type {
  PrintActivity,
  PrintService,
  PublishedArtifact,
} from "./print-service";
import type { PrintWorkspace } from "./print-workspace";

export interface PrintViewPorts {
  workspace: PrintWorkspace;
  service: PrintService;
  download(bytes: Uint8Array<ArrayBuffer>, fileName: string): void;
}

/** A file name from the book title, without characters files cannot hold. */
export function pdfFileName(title: string): string {
  const name = title
    .replace(/[\\/:*?"<>|\p{Cc}]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80)
    .trim();
  return `${name || "book"}.pdf`;
}

const plural = (count: number, noun: string) =>
  `${count} ${noun}${count === 1 ? "" : "s"}`;
const madeAt = (published: PublishedArtifact) =>
  new Date(published.madeAt).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
const describePrevious = (published: PublishedArtifact) =>
  `saved revision ${published.source.revision}, made at ${madeAt(published)}`;

function describeActivity(
  activity: PrintActivity,
  current: PublishedArtifact | undefined,
): string {
  switch (activity.kind) {
    case "idle":
      return current
        ? `PDF ready: ${plural(current.artifact.totalPages, "page")}, made from saved revision ${current.source.revision}.`
        : "Opening your book…";
    case "waiting":
      return "The book or layout changed. A new PDF will be made in a moment.";
    case "generating":
      return activity.progress?.stage === "checking"
        ? "Making the PDF: checking pages…"
        : "Making the PDF: laying out pages…";
    case "failed":
      return `The PDF could not be made. ${activity.message}`;
    case "cancelled":
      return "Making the PDF was cancelled. Nothing was downloaded.";
    case "unavailable":
      return activity.message;
  }
}

function rangeRows(published: PublishedArtifact): HTMLTableRowElement[] {
  const row = (label: string, pages: string, count: number, header = false) => {
    const tr = document.createElement("tr");
    const th = document.createElement("th");
    th.scope = "row";
    th.textContent = label;
    const range = document.createElement(header ? "th" : "td");
    range.textContent = pages;
    const total = document.createElement(header ? "th" : "td");
    total.textContent = String(count);
    tr.append(th, range, total);
    return tr;
  };
  const { artifact } = published;
  const span = (start: number, end: number) =>
    start === end ? `${start}` : `${start}–${end}`;
  return [
    ...(artifact.frontMatterPages
      ? [
          row(
            "Front matter",
            span(1, artifact.frontMatterPages),
            artifact.frontMatterPages,
          ),
        ]
      : []),
    ...artifact.chapters.map((chapter) =>
      row(chapter.title, span(chapter.start, chapter.end), pageCount(chapter)),
    ),
    row("Total", span(1, artifact.totalPages), artifact.totalPages, true),
  ];
}

/** The print page: the PDF's status, download and pages, and its layout. */
export function mountPrintView(root: HTMLElement, ports: PrintViewPorts) {
  const { workspace, service } = ports;
  root.innerHTML = `<header class="print-header"><p>THE NOVEL WAY</p><h1>Print and PDF</h1><nav aria-label="App"><a href="/writing.html">Write</a> <a href="/reader.html">Read book</a></nav></header>
  <main class="print-columns"><section class="print-panel" aria-labelledby="pdf-title"><h2 id="pdf-title">PDF</h2><p class="print-book"></p><p class="print-activity" role="status" aria-live="polite"></p>
  <div class="print-actions"><button type="button" data-download disabled>Download PDF</button><button type="button" data-cancel hidden>Cancel</button><button type="button" data-retry hidden>Try again</button></div>
  <div class="print-previous" hidden><p></p><button type="button" data-previous></button></div>
  <table class="print-ranges" hidden><caption></caption><thead><tr><th scope="col">Part</th><th scope="col">Pages</th><th scope="col">Page count</th></tr></thead><tbody></tbody></table>
  <p class="print-hint">Every chapter starts on a new page. The PDF holds only the manuscript: notes, planning and brainstorming are never printed.</p></section>
  <section class="print-panel print-layout" aria-labelledby="layout-title"></section><p class="print-save" role="status"></p></main>`;
  const get = <T extends HTMLElement>(selector: string) => {
    const element = root.querySelector<T>(selector);
    if (!element) throw new Error(`Print control is missing: ${selector}`);
    return element;
  };
  const bookLine = get(".print-book");
  const activityLine = get(".print-activity");
  const downloadButton = get<HTMLButtonElement>("[data-download]");
  const cancelButton = get<HTMLButtonElement>("[data-cancel]");
  const retryButton = get<HTMLButtonElement>("[data-retry]");
  const previous = get(".print-previous");
  const previousButton = get<HTMLButtonElement>("[data-previous]");
  const ranges = get<HTMLTableElement>(".print-ranges");
  const saveLine = get(".print-save");
  const layoutView = mountPrintLayoutView(get(".print-layout"), {
    current: () => workspace.layout,
    change: (layout) => void workspace.setLayout(layout),
  });
  let shownLayout = "";
  const title = () =>
    workspace.book.kind === "ready" ? workspace.book.title : "";

  const render = () => {
    const { activity, current, previous: earlier } = service.snapshot();
    const { book } = workspace;
    bookLine.textContent =
      book.kind === "ready"
        ? `“${book.title.trim() || "Untitled book"}” · saved revision ${book.revision}`
        : "";
    setLiveText(activityLine, describeActivity(activity, current));
    downloadButton.disabled = !current;
    cancelButton.hidden =
      activity.kind !== "generating" && activity.kind !== "waiting";
    retryButton.hidden =
      activity.kind !== "failed" && activity.kind !== "cancelled";
    previous.hidden = !earlier;
    if (earlier) {
      get(".print-previous p").textContent =
        `An earlier PDF (${describePrevious(earlier)}) is available. It does not include later changes to the book or layout.`;
      previousButton.textContent = `Download earlier PDF (saved revision ${earlier.source.revision})`;
    }
    const shown = current ?? earlier;
    ranges.hidden = !shown;
    if (shown) {
      get(".print-ranges caption").textContent = current
        ? "Pages in this PDF"
        : `Pages in the earlier PDF (${describePrevious(shown)})`;
      get(".print-ranges tbody").replaceChildren(...rangeRows(shown));
    }
    setLiveText(
      saveLine,
      workspace.saveStatus === "failed"
        ? "The print layout could not be saved in this browser. It is used for this PDF; change it again to retry saving."
        : workspace.layoutUnreadable
          ? "The saved print layout could not be read, so the recommended layout is in use. Change any setting to replace it."
          : "",
    );
    const layout = JSON.stringify(workspace.layout);
    if (
      layout !== shownLayout &&
      !root
        .querySelector(".print-layout form")
        ?.contains(document.activeElement)
    ) {
      shownLayout = layout;
      layoutView.show(workspace.layout);
    }
  };
  downloadButton.addEventListener("click", () => {
    const { current } = service.snapshot();
    if (current) ports.download(current.artifact.bytes, pdfFileName(title()));
  });
  previousButton.addEventListener("click", () => {
    const { previous: earlier } = service.snapshot();
    if (earlier)
      ports.download(
        earlier.artifact.bytes,
        pdfFileName(`${title()} (revision ${earlier.source.revision})`),
      );
  });
  cancelButton.addEventListener("click", () => service.cancel());
  retryButton.addEventListener("click", () => service.retry());
  const unsubscribe = [workspace.subscribe(render), service.subscribe(render)];
  render();
  return {
    dispose() {
      for (const stop of unsubscribe) stop();
    },
  };
}
