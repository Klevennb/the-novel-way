import { chapterDestination, blockDestination } from "../print/content";
import type { mountPdf, PrintService, PrintWorkspace } from "../print";
import type { ReaderBook } from "./reader-content";
import { pageForPosition, positionForPage } from "./fixed-page-position";
import type { ReadingSession } from "./reading-session";

export interface FixedReaderPorts {
  service: PrintService;
  workspace: PrintWorkspace;
  download(bytes: Uint8Array<ArrayBuffer>): void;
}
export interface FixedReaderContext {
  current(): { book: ReaderBook; session: ReadingSession } | undefined;
  remember(): void;
  restore(): Promise<void>;
}

/** PDF presentation owns its workers and DOM, never book storage. */
export function mountFixedReader(
  root: HTMLElement,
  ports: FixedReaderPorts,
  context: FixedReaderContext,
) {
  const toggle = document.createElement("button");
  toggle.textContent = "Fixed pages";
  toggle.type = "button";
  toggle.disabled = true;
  toggle.setAttribute("aria-pressed", "false");
  root.querySelector(".reader-bar")?.append(toggle);
  const panel = document.createElement("section");
  panel.hidden = true;
  panel.className = "fixed-reader";
  panel.setAttribute("aria-label", "Fixed pages");
  panel.innerHTML = `<nav aria-label="Page navigation"><button data-action="previous">Previous page</button><button data-action="next">Next page</button><button data-action="width">Fit width</button><button data-action="out">Zoom out</button><button data-action="in">Zoom in</button><button data-action="download">Download PDF</button><button data-action="retry">Retry PDF</button><a href="/print.html">Print layout</a></nav><p role="status"></p><div class="fixed-viewport"><div class="fixed-pdf" tabindex="0" aria-label="PDF pages; use Page Up and Page Down to navigate"></div></div>`;
  root.querySelector(".reader-main")?.append(panel);
  const container = panel.querySelector<HTMLDivElement>(".fixed-pdf");
  const status = panel.querySelector("p");
  if (!container || !status) throw new Error("Fixed reader controls missing");
  const surface = container;
  const message = status;
  let active = false;
  let disposed = false;
  let version = 0;
  let key: string | undefined;
  let viewer: Awaited<ReturnType<typeof mountPdf>> | undefined;
  let destinations = new Map<string, number>();
  let mounting = false;
  let mountController: AbortController | undefined;
  const article = root.querySelector<HTMLElement>("#reader-chapter");

  async function close() {
    ++version;
    mountController?.abort();
    mountController = undefined;
    const old = viewer;
    viewer = undefined;
    key = undefined;
    delete surface.dataset.artifactKey;
    await old?.close();
  }
  function record(page: number) {
    const current = context.current();
    if (!active || !current || !key || mounting) return;
    const { book, session } = current;
    session.setFixed({ artifactKey: key, pageIndex: page - 1 });
    const position = positionForPage(book, page, destinations);
    if (position) {
      session.setPosition(position);
      for (const list of root.querySelectorAll(".reader-contents")) {
        for (const [index, button] of [
          ...list.querySelectorAll("button"),
        ].entries()) {
          if (book.chapters[index]?.id === position.chapterId)
            button.setAttribute("aria-current", "true");
          else button.removeAttribute("aria-current");
        }
      }
    }
  }
  let queue = Promise.resolve();
  function update(): Promise<void> {
    queue = queue.then(render, render);
    return queue;
  }
  async function render() {
    if (!active || disposed) return;
    const snapshot = ports.service.snapshot();
    const artifact = snapshot.current?.artifact;
    const download = panel.querySelector<HTMLButtonElement>(
      '[data-action="download"]',
    );
    if (download) download.disabled = !artifact;
    if (!artifact) {
      await close();
      const activity = snapshot.activity;
      message.textContent =
        activity.kind === "failed" || activity.kind === "unavailable"
          ? activity.message
          : "Preparing fixed pages. Scrolling reading remains available.";
      return;
    }
    if (key === artifact.key) return;
    await close();
    const request = version;
    mounting = true;
    message.textContent = "Loading PDF pages...";
    const current = context.current();
    if (!current) return;
    const remembered = current.session.fixed;
    const initialPage =
      remembered?.artifactKey === artifact.key
        ? Math.min(remembered.pageIndex + 1, artifact.totalPages)
        : 1;
    try {
      const { mountPdf } = await import("../print");
      if (request !== version || !active || disposed) return;
      mountController = new AbortController();
      const mounted = await mountPdf(
        surface,
        artifact.bytes,
        (page, total) => {
          if (request !== version) return;
          message.textContent = `Page ${page} of ${total}`;
          const previous = panel.querySelector<HTMLButtonElement>(
            '[data-action="previous"]',
          );
          const next = panel.querySelector<HTMLButtonElement>(
            '[data-action="next"]',
          );
          if (previous) previous.disabled = page === 1;
          if (next) next.disabled = page === total;
          record(page);
        },
        { page: initialPage, width: true },
        mountController.signal,
      );
      if (request !== version || disposed) {
        await mounted.close();
        return;
      }
      viewer = mounted;
      destinations = await mounted.destinationPages(
        current.book.chapters.flatMap((chapter) => [
          chapterDestination(chapter.id),
          ...chapter.blocks.map((block) =>
            blockDestination(chapter.id, block.id),
          ),
        ]),
      );
      if (request !== version) return;
      key = artifact.key;
      const targetPage =
        remembered?.artifactKey === key
          ? initialPage
          : pageForPosition(
              current.book,
              current.session.position,
              destinations,
            );
      mounted.go(targetPage);
      mounting = false;
      current.session.setFixed({ artifactKey: key, pageIndex: targetPage - 1 });
      surface.dataset.artifactKey = key;
    } catch (error) {
      if (request !== version) return;
      await close();
      console.error("Fixed reader could not load PDF", error);
      message.textContent =
        "PDF pages could not be loaded. Retry PDF or switch to scrolling reading.";
    }
  }
  toggle.addEventListener("click", () => {
    if (!active) context.remember();
    active = !active;
    panel.hidden = !active;
    if (article) article.hidden = active;
    toggle.textContent = active ? "Scrolling reading" : "Fixed pages";
    toggle.setAttribute("aria-pressed", String(active));
    if (active) {
      void ports.workspace
        .refresh(0, true)
        .then(update)
        .catch((error: unknown) => {
          console.error("Fixed pages unavailable", error);
          message.textContent =
            "Could not prepare pages. Switch to scrolling or retry.";
        });
    } else {
      void close();
      void context.restore();
    }
  });
  panel.addEventListener("click", (event) => {
    const action =
      event.target instanceof HTMLElement
        ? event.target.dataset.action
        : undefined;
    if (action === "next") viewer?.next();
    if (action === "previous") viewer?.previous();
    if (action === "width") viewer?.fitWidth();
    if (action === "in") viewer?.zoom(1.2);
    if (action === "out") viewer?.zoom(1 / 1.2);
    if (action === "retry") {
      void close()
        .then(() => {
          ports.service.retry();
          return ports.workspace.refresh(0, true).then(update);
        })
        .catch((error: unknown) => {
          console.error("Fixed pages retry failed", error);
          message.textContent =
            "Could not prepare pages. Check browser storage permissions and retry, or switch to scrolling.";
        });
    }
    if (action === "download") {
      const artifact = ports.service.snapshot().current?.artifact;
      if (artifact) ports.download(artifact.bytes);
    }
  });
  surface.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
      return;
    if (event.key === "PageDown" || event.key === "ArrowRight") {
      event.preventDefault();
      viewer?.next();
    }
    if (event.key === "PageUp" || event.key === "ArrowLeft") {
      event.preventDefault();
      viewer?.previous();
    }
  });
  const unsubscribe = ports.service.subscribe(() => {
    void update();
  });
  return {
    get active() {
      return active;
    },
    openChapter(id: string) {
      viewer?.go(destinations.get(chapterDestination(id)) ?? 1);
      surface.focus();
    },
    refresh() {
      toggle.disabled = !active && !context.current();
      if (active) {
        if (article) article.hidden = true;
        void ports.workspace
          .refresh(0, true)
          .then(update)
          .catch((error: unknown) => {
            console.error("Fixed pages refresh failed", error);
            message.textContent =
              "Could not refresh pages. Switch to scrolling or retry.";
          });
      }
    },
    dispose() {
      disposed = true;
      unsubscribe();
      void close();
      ports.service.dispose();
      panel.remove();
      toggle.remove();
    },
  };
}
