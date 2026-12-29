import {
  applyReadingPreferences,
  chapterLabel,
  isTitleOnly,
  mountContentsDrawer,
  mountMarkerNavigation,
  mountReaderSettings,
  renderChapter,
  renderContents,
  shownPlace,
  showPlace,
  type PictureDisplay,
  type ReaderChapter,
  type ReadingSession,
} from "../reader";
import { readerControls } from "./personal-reader-markup";
import type { VersionManifest } from "./sharing-contract";

export function mountPersonalChapter(
  root: HTMLElement,
  manifest: VersionManifest,
  session: ReadingSession,
  open: (index: number) => void,
  signal: AbortSignal,
) {
  const find = readerControls(root);
  const bar = find(".reader-bar");
  const line = () => bar.getBoundingClientRect().bottom;
  const text = find(".reader-text");
  const heading = find("#reader-chapter-title");
  const drawer = mountContentsDrawer(find("#reader-drawer"), find("#contents"));
  const previous = find<HTMLButtonElement>("#reader-previous");
  const next = find<HTMLButtonElement>("#reader-next");
  let chapter: ReaderChapter | undefined;
  let index = 0;
  let restoredY = 0;
  let sizing = false;

  function remember() {
    if (
      !chapter ||
      sizing ||
      markers.inspecting ||
      window.scrollY === restoredY
    )
      return;
    restoredY = window.scrollY;
    const place = restoredY > 0 ? shownPlace(text, line()) : undefined;
    session.setPosition({
      chapterId: chapter.id,
      chapterIndex: index,
      blockId: place?.blockId ?? null,
      blockIndex: place
        ? chapter.blocks.findIndex((block) => block.id === place.blockId)
        : 0,
      offset: place?.offset ?? 0,
    });
  }
  function align() {
    const place = session.position;
    if (place?.blockId)
      showPlace(text, { blockId: place.blockId, offset: place.offset }, line());
    restoredY = window.scrollY;
  }
  const markers = mountMarkerNavigation(
    text,
    find("#reader-marker"),
    find("#marker-status"),
    {
      chapter: () => chapter,
      remember,
      restoreScroll(top, width) {
        if (width !== innerWidth) return align();
        window.scrollTo({ top, behavior: "instant" });
        restoredY = window.scrollY;
      },
      focusReading: () => heading.focus({ preventScroll: true }),
    },
  );
  applyReadingPreferences(root, session.preferences);
  mountReaderSettings(find("#reader-settings"), find("#settings"), {
    current: () => session.preferences,
    change(preferences) {
      remember();
      session.setPreferences(preferences);
      applyReadingPreferences(root, preferences);
      align();
    },
  });
  const report = () => {
    find("#save").textContent =
      session.status === "failed"
        ? "Your place and settings couldn’t be saved. Check your browser’s storage permissions."
        : session.unreadable
          ? "Your saved place and settings couldn’t be read. Using defaults."
          : "";
  };
  session.subscribe(report);
  report();

  const flush = () => {
    // Leaving the invitation screen must not overwrite a place from another tab.
    if (!chapter) return;
    remember();
    void session.flush();
  };
  window.addEventListener("scroll", remember, { signal, passive: true });
  window.addEventListener("pagehide", flush, { signal });
  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.hidden) flush();
    },
    { signal },
  );
  previous.onclick = () => open(index - 1);
  next.onclick = () => open(index + 1);
  window.addEventListener(
    "keydown",
    (event) => {
      if (
        !chapter ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        root.querySelector("dialog[open]") ||
        event.defaultPrevented
      )
        return;
      if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        event.preventDefault();
        open(index + (event.key === "ArrowRight" ? 1 : -1));
      }
    },
    { signal },
  );

  function navigation(current: ReaderChapter) {
    previous.hidden = index === 0;
    next.hidden = index === manifest.chapters.length - 1;
    renderContents(drawer.list, manifest, current.id, {
      open(id) {
        drawer.closeForChapter();
        open(manifest.chapters.findIndex((item) => item.id === id));
      },
    });
    find(".chapter-info").textContent =
      `${manifest.title || "Untitled book"} · Chapter ${index + 1} of ${manifest.chapters.length}`;
    heading.textContent = chapterLabel(current.title, index);
    find(".reader-empty-chapter").hidden = !isTitleOnly(current);
  }
  return {
    get currentIndex() {
      return chapter ? index : undefined;
    },
    disable(disabled: boolean) {
      for (const button of [
        previous,
        next,
        find<HTMLButtonElement>("#contents"),
        ...drawer.list.querySelectorAll("button"),
      ])
        button.disabled = disabled;
    },
    async show(current: ReaderChapter, at: number, pictures: PictureDisplay) {
      chapter = current;
      index = at;
      sizing = true;
      navigation(current);
      if (session.position?.chapterId !== chapter.id) {
        session.setPosition({
          chapterId: chapter.id,
          chapterIndex: index,
          blockId: null,
          blockIndex: 0,
          offset: 0,
        });
        void session.flush();
      }
      const loading = renderChapter(text, current, pictures, () => {
        /* The figure shows its own error. */
      });
      markers.refreshed();
      heading.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: "instant" });
      await loading;
      if (signal.aborted || chapter !== current) return;
      align();
      sizing = false;
    },
  };
}
