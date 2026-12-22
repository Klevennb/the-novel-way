import { mountFixedReader, type FixedReaderPorts } from "./fixed-page-reader";
import { openWritingBook } from "../book";
import { isTitleOnly, readerBook, type ReaderBook } from "./reader-content";
import {
  chapterLabel,
  mountContentsDrawer,
  renderContents,
} from "./reader-contents-view";
import { shownPlace, showPlace } from "./reader-place";
import {
  renderChapter,
  type PictureDisplay,
  type PictureProblem,
} from "./reader-render";
import {
  applyReadingPreferences,
  mountReaderSettings,
} from "./reader-settings-view";
import { positionIn, resolvePosition } from "./reading-position";
import { ReadingSession } from "./reading-session";
import { defaultReadingPreferences, type ReadingStore } from "./reading-state";
import { readerMarkup, readerMessages } from "./reader-markup";
import { mountMarkerNavigation } from "./reader-marker-navigation";

export interface ScrollingReaderPorts {
  /** The stored book, unvalidated; null when there is none. */
  load(): Promise<unknown>;
  store: ReadingStore;
  fixed?: FixedReaderPorts;
  pictures: PictureDisplay;
  navigate(href: string): void;
}
export interface ScrollingReader {
  /** Reload the book, keeping the nearest surviving reading place. */
  refresh(): Promise<void>;
  /** Write the remembered place now, such as when the page is hidden. */
  flush(): Promise<void>;
  dispose(): void;
}

export function mountScrollingReader(
  root: HTMLElement,
  ports: ScrollingReaderPorts,
): ScrollingReader {
  root.innerHTML = readerMarkup;
  const find = <T extends HTMLElement>(selector: string): T => {
    const found = root.querySelector<T>(selector);
    if (!found) throw new Error(`Reader control is missing: ${selector}`);
    return found;
  };
  const bar = find<HTMLElement>(".reader-bar");
  const text = find<HTMLElement>(".reader-text");
  const heading = find<HTMLHeadingElement>("#reader-chapter-title");
  const sidebar = find<HTMLOListElement>(".reader-sidebar ol");
  const contentsButton = find<HTMLButtonElement>("#reader-contents-toggle");
  const settingsButton = find<HTMLButtonElement>("#reader-settings-toggle");
  const drawer = mountContentsDrawer(
    find<HTMLDialogElement>("#reader-drawer"),
    contentsButton,
  );
  let book: ReaderBook | undefined;
  let shown = "";
  let chapterId: string | undefined;
  let session: ReadingSession | undefined;
  /** Increases with each shown chapter; stale restores give up. */
  let showRequest = 0;
  /** While a place is being restored, scrolling does not record a place. */
  let restoring = false;
  let loading: Promise<void> | undefined;
  let scrollTimer: ReturnType<typeof setTimeout> | undefined;
  const line = () => bar.getBoundingClientRect().bottom;
  // Reflow can put an exact offset in the middle of a line. Measuring the
  // restored line again would replace that offset with its first character.
  let restoredY: number | undefined;
  let layoutWidth = window.innerWidth;
  function alignPlace(place: { blockId: string | null; offset: number }) {
    layoutWidth = window.innerWidth;
    restoredY = undefined;
    if (
      place.blockId &&
      showPlace(text, { blockId: place.blockId, offset: place.offset }, line())
    )
      restoredY = window.scrollY;
  }

  const markers = mountMarkerNavigation(
    text,
    find<HTMLDialogElement>("#reader-marker"),
    find<HTMLElement>("#reader-marker-notice"),
    {
      chapter: () => book?.chapters.find((item) => item.id === chapterId),
      remember: () => {
        clearTimeout(scrollTimer);
        recordPlace();
      },
      restoreScroll: (top, width) => {
        if (width !== window.innerWidth) {
          if (session?.position) alignPlace(session.position);
          return;
        }
        window.scrollTo({ top, behavior: "instant" });
        layoutWidth = width;
        restoredY = window.scrollY;
      },
      focusReading: () => heading.focus({ preventScroll: true }),
    },
  );

  const report = () => {
    const status = find<HTMLElement>("#reader-save-status");
    status.textContent = !session
      ? ""
      : session.status === "failed"
        ? readerMessages.saveFailed
        : session.unreadable
          ? readerMessages.unreadable
          : "";
  };
  mountReaderSettings(find("#reader-settings"), settingsButton, {
    current: () => session?.preferences ?? { ...defaultReadingPreferences },
    change: (preferences) => {
      if (!session) return;
      recordPlace();
      session.setPreferences(preferences);
      applyReadingPreferences(root, preferences);
      if (session.position && !fixed?.active) alignPlace(session.position);
    },
  });
  const showState = (kind: "loading" | "book" | "message") => {
    root.dataset.state = kind;
    find<HTMLElement>("#reader-message").hidden = kind === "book";
    find<HTMLElement>("#reader-chapter").hidden = kind !== "book";
    contentsButton.hidden = kind !== "book";
  };
  const showMessage = (title: string, body: string, retry = false) => {
    showState("message");
    find<HTMLElement>("#reader-message h2").textContent = title;
    find<HTMLElement>("#reader-message p").textContent = body;
    find<HTMLButtonElement>("#reader-retry").hidden = !retry;
  };

  const problems = { missing: 0, damaged: 0 };
  const showProblems = () => {
    const total = problems.missing + problems.damaged;
    const alert = find<HTMLElement>("#reader-problems");
    alert.hidden = !total;
    alert.textContent = total
      ? `${total === 1 ? "1 picture" : `${total} pictures`} in this chapter cannot be shown. Each one is marked where it belongs.`
      : "";
  };

  function navigation(current: ReaderBook, index: number) {
    const set = (selector: string, target: number, label: string) => {
      const button = find<HTMLButtonElement>(selector);
      const chapter = current.chapters[target];
      button.hidden = !chapter;
      button.dataset.chapterId = chapter?.id ?? "";
      button.textContent = chapter
        ? `${label}: ${chapterLabel(chapter.title, target)}`
        : "";
    };
    set("#reader-previous", index - 1, "Previous chapter");
    set("#reader-next", index + 1, "Next chapter");
  }

  /** Draw one chapter and scroll to a place in it once pictures are sized. */
  async function show(
    current: ReaderBook,
    id: string,
    place: { blockId: string | null; offset: number },
    focus: boolean,
  ) {
    const index = current.chapters.findIndex((chapter) => chapter.id === id);
    const chapter = current.chapters[index];
    if (!chapter) throw new Error("This chapter is not in the book.");
    const request = ++showRequest;
    restoring = true;
    chapterId = id;
    showState("book");
    heading.textContent = chapterLabel(chapter.title, index);
    find<HTMLElement>("#reader-empty-chapter").hidden = !isTitleOnly(chapter);
    problems.missing = problems.damaged = 0;
    showProblems();
    const open = (target: string) => {
      drawer.closeForChapter();
      void openChapter(target);
    };
    for (const list of [sidebar, drawer.list])
      renderContents(list, current, id, { open });
    navigation(current, index);
    // A picture from a chapter no longer shown must not count here.
    const problem = (kind: PictureProblem) => {
      if (request !== showRequest) return;
      problems[kind]++;
      showProblems();
    };
    const loaded = renderChapter(text, chapter, ports.pictures, problem);
    if (focus) heading.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "instant" });
    await loaded.catch(() => undefined);
    if (request !== showRequest) return;
    alignPlace(place);
    // Let the restoring scroll settle before scrolling records a place again.
    requestAnimationFrame(() => {
      if (request !== showRequest) return;
      restoring = false;
      if (layoutWidth !== window.innerWidth) alignPlace(place);
    });
  }

  async function openChapter(id: string) {
    if (!book || !session) return;
    markers.clearNotice();
    session.setFixed(undefined);
    session.setPosition(positionIn(book, id, null));
    if (fixed?.active) {
      fixed.openChapter(id);
      return;
    }
    await show(book, id, { blockId: null, offset: 0 }, true);
  }

  const recordPlace = () => {
    if (!book || !session || !chapterId || restoring || fixed?.active) return;
    // Inspecting a marker never moves the remembered reading place.
    if (markers.inspecting) return;
    if (window.innerWidth !== layoutWidth || window.scrollY === restoredY)
      return;
    restoredY = undefined;
    const place = shownPlace(text, line());
    const position = positionIn(
      book,
      chapterId,
      place?.blockId ?? null,
      place?.offset ?? 0,
    );
    if (JSON.stringify(position) !== JSON.stringify(session.position))
      session.setFixed(undefined);
    session.setPosition(position);
  };
  const fixed = ports.fixed
    ? mountFixedReader(root, ports.fixed, {
        current: () => (book && session ? { book, session } : undefined),
        remember: recordPlace,
        restore: async () => {
          if (!book || !session) return;
          const place = resolvePosition(book, session.position);
          if (place) await show(book, place.chapterId, place, false);
        },
      })
    : undefined;
  async function flush() {
    clearTimeout(scrollTimer);
    recordPlace();
    await session?.flush();
  }
  const onScroll = () => {
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(recordPlace, 150);
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  const onResize = () => {
    if (restoring || fixed?.active || layoutWidth === window.innerWidth) return;
    if (session?.position) alignPlace(session.position);
  };
  window.addEventListener("resize", onResize);

  async function load() {
    const opened = openWritingBook(await ports.load());
    if (opened.kind === "empty") {
      book = undefined;
      fixed?.refresh();
      showMessage(readerMessages.noBookTitle, readerMessages.noBook);
      return;
    }
    if (opened.kind === "recovery") {
      book = undefined;
      fixed?.refresh();
      showMessage(readerMessages.recoveryTitle, readerMessages.recovery);
      return;
    }
    const next = readerBook(opened.saved.book);
    const serialized = JSON.stringify(next);
    if (session?.bookId !== opened.saved.book.id) {
      session?.dispose();
      session = await ReadingSession.open(ports.store, opened.saved.book.id);
      session.subscribe(report);
      applyReadingPreferences(root, session.preferences);
      shown = "";
    } else if (serialized === shown) {
      fixed?.refresh();
      return;
    }
    // Remember the place in the content still shown before replacing it.
    if (shown && chapterId) recordPlace();
    book = next;
    shown = serialized;
    find<HTMLElement>("#reader-book-title").textContent =
      next.title.trim() || "Untitled book";
    report();
    const resolved = resolvePosition(next, session.position);
    if (!resolved) {
      fixed?.refresh();
      showMessage(readerMessages.noChaptersTitle, readerMessages.noChapters);
      return;
    }
    const {
      chapterId: id,
      chapterIndex,
      blockId,
      blockIndex,
      offset,
    } = resolved;
    session.setPosition({
      chapterId: id,
      chapterIndex,
      blockId,
      blockIndex,
      offset,
    });
    await show(next, id, { blockId, offset }, false);
    fixed?.refresh();
  }

  const attempt = async () => {
    try {
      await load();
    } catch (error) {
      console.error(
        "Reader could not open the book",
        error instanceof Error ? error.name : "Unknown error",
      );
      book = undefined;
      shown = "";
      fixed?.refresh();
      showMessage(readerMessages.failedTitle, readerMessages.failed, true);
    }
    markers.refreshed();
  };
  // Change notifications and polling may overlap; load one at a time.
  const refresh = (): Promise<void> =>
    (loading ??= attempt().finally(() => {
      loading = undefined;
    }));
  // Leaving through the app finishes remembering the place first.
  for (const link of bar.querySelectorAll<HTMLAnchorElement>("a[href]"))
    link.addEventListener("click", (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
        return;
      event.preventDefault();
      void flush().finally(() => ports.navigate(link.href));
    });
  find<HTMLButtonElement>("#reader-retry").addEventListener("click", () => {
    void refresh();
  });
  for (const selector of ["#reader-previous", "#reader-next"])
    find<HTMLButtonElement>(selector).addEventListener("click", (event) => {
      const target = event.currentTarget;
      if (target instanceof HTMLButtonElement && target.dataset.chapterId)
        void openChapter(target.dataset.chapterId);
    });
  showState("loading");
  void refresh();
  return {
    refresh,
    flush,
    dispose: () => {
      clearTimeout(scrollTimer);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      fixed?.dispose();
      session?.dispose();
    },
  };
}
