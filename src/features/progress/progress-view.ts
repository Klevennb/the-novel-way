import { openWritingBook, goalSummary, goalMessage } from "../book";
import { setLiveText } from "../../shared/ui/live-text";
import { progressSummary, signedWords } from "./progress-summary";
import { growthChart, renderProgressTables } from "./progress-render";
import { mountPrintPages, type PrintPagesPorts } from "./print-pages-view";

export interface ProgressPorts {
  load(): Promise<unknown>;
  now(): string;
  /** Start print page counting; omitted where no PDF can be made. */
  pages?: () => Promise<PrintPagesPorts>;
}

/** Read-only presentation: all persistence remains behind the injected load port. */
export function mountProgressView(root: HTMLElement, ports: ProgressPorts) {
  root.innerHTML = `<header><p>THE NOVEL WAY</p><h1>Writing progress</h1><nav aria-label="App"><a href="/writing.html">Write</a> <a href="/reader.html">Read book</a></nav></header><p id="progress-error" role="alert" hidden></p><button id="progress-retry" type="button" hidden>Retry progress</button><main><h2 id="progress-title">Opening your book...</h2><p id="progress-message"></p><section id="progress-data" hidden><dl><dt>Total manuscript words</dt><dd id="progress-total"></dd><dt>Today's net growth</dt><dd id="progress-today"></dd></dl><p id="progress-zone"></p><p id="progress-goal"></p><p id="progress-goal-pace" aria-live="polite"></p><a href="/writing.html#writing-goal">Set or revise writing goal</a><section id="progress-pages" class="progress-pages" aria-label="Print pages"></section><p>Text changes are net additions minus deletions, including paste and undo/redo. Formatting, titles, notes and brainstorming do not add manuscript words. Chapter removal and restoration are structural adjustments.</p><p id="progress-no-chapters" hidden>No chapters remain in the manuscript. Create or restore a chapter on the writing page.</p><p id="progress-no-history" hidden>No word-count changes have been recorded yet. Start writing; daily growth works with or without a writing goal.</p><section id="progress-chart" aria-label="Daily growth chart"></section><section id="progress-tables" aria-label="Progress tables"></section></section></main>`;
  const find = <T extends HTMLElement>(selector: string): T => {
    const item = root.querySelector<T>(selector);
    if (!item) throw new Error(`Progress control missing: ${selector}`);
    return item;
  };
  let shown = "";
  /** The saved revision whose words are on screen. */
  let revision: number | undefined;
  const pages = ports.pages
    ? mountPrintPages(find("#progress-pages"), ports.pages)
    : undefined;
  let loading: Promise<void> | undefined;
  let disposed = false;
  async function load() {
    try {
      const opened = openWritingBook(await ports.load());
      if (disposed) return;
      find("#progress-error").hidden = true;
      find("#progress-retry").hidden = true;
      if (opened.kind !== "editable") {
        shown = "";
        revision = undefined;
        find("#progress-data").hidden = true;
        find("#progress-title").textContent =
          opened.kind === "empty" ? "No book yet" : "This book needs recovery";
        find("#progress-message").textContent =
          opened.kind === "empty"
            ? "Open the writing page to create a book or restore a backup."
            : "The saved book cannot be read by this version. It has been preserved. Open the writing page to recover it.";
        return;
      }
      const { book } = opened.saved;
      revision = opened.saved.revision;
      const now = ports.now();
      const summary = progressSummary(book, now);
      const goal = goalSummary(book, now);
      const signature = JSON.stringify([
        book.id,
        opened.saved.revision,
        book.title,
        book.goal,
        summary,
        goal,
      ]);
      find("#progress-title").textContent =
        book.title.trim() || "Untitled book";
      if (signature === shown) return;
      shown = signature;
      find("#progress-data").hidden = false;
      find("#progress-message").textContent =
        "These figures describe saved writing. Unsaved changes appear after they are saved.";
      find("#progress-total").textContent =
        summary.totalWords.toLocaleString("en-US");
      find("#progress-today").textContent = signedWords(summary.todayGrowth);
      find("#progress-zone").textContent =
        `Reporting date: ${summary.today}. Fixed book timezone: ${summary.reportingTimeZone}. Dates are captured when editing, even when saving finishes later.`;
      find("#progress-goal").textContent = book.goal
        ? `Writing goal: ${book.goal.target.toLocaleString("en-US")} words, ${book.goal.start} to ${book.goal.end}.`
        : "No writing goal is set. Daily growth and chapter progress work without a goal.";
      setLiveText(find("#progress-goal-pace"), goalMessage(goal));
      find("#progress-no-chapters").hidden = summary.chapters.length > 0;
      find("#progress-no-history").hidden = summary.daily.length > 0;
      find("#progress-chart").replaceChildren(
        ...(summary.daily.length ? [growthChart(summary.daily)] : []),
      );
      renderProgressTables(find("#progress-tables"), summary);
    } catch (error) {
      if (disposed) return;
      console.error(
        "Progress could not load saved writing",
        error instanceof Error ? error.name : "Unknown error",
      );
      setLiveText(
        find("#progress-error"),
        shown
          ? "Progress could not refresh. The figures below show the last successfully read saved writing. Stored data is preserved. Check the book link and retry."
          : "Progress could not open the selected book. Stored data is preserved. Verify the book link. Check storage permissions and retry.",
      );
      find("#progress-error").hidden = false;
      find("#progress-retry").hidden = false;
      find("#progress-title").textContent = "This book needs recovery";
    }
  }
  const refresh = (): Promise<void> =>
    (loading ??= load()
      .then(() => pages?.refresh(revision))
      .finally(() => {
        loading = undefined;
      }));
  find("#progress-retry").addEventListener("click", () => {
    void refresh();
  });
  void refresh();
  return {
    refresh,
    dispose() {
      disposed = true;
      pages?.dispose();
    },
  };
}
