import {
  isReaderMarker,
  type ReaderChapter,
  type ReaderMarker,
} from "./reader-content";
import { mountMarkerDialog } from "./reader-marker-dialog";

export const removedMarkerNotice = (kind: ReaderMarker["kind"]) =>
  `The ${kind === "footnote" ? "footnote" : "citation"} you were reading was removed in a newer saved version of the book. You are back at your reading place.`;

/** The marker with this identity in a chapter, if it is still there. */
export function chapterMarker(
  chapter: ReaderChapter | undefined,
  id: string,
): ReaderMarker | undefined {
  for (const block of chapter?.blocks ?? [])
    if ("runs" in block)
      for (const run of block.runs)
        if (isReaderMarker(run) && run.id === id) return run;
}

export interface MarkerNavigationPorts {
  /** The chapter currently shown in the scrolling reader. */
  chapter(): ReaderChapter | undefined;
  /** Remember the reading place before the marker is inspected. */
  remember(): void;
  /** Put the text back where it was, or at the reading place if it reflowed. */
  restoreScroll(top: number, width: number): void;
  /** Focus a surviving place after the open marker was removed. */
  focusReading(): void;
}

interface Inspected {
  id: string;
  kind: ReaderMarker["kind"];
  chapterId: string;
  top: number;
  width: number;
}

/**
 * Open footnotes and cited sources from their markers and return to the
 * exact occurrence that opened them, at the same scroll position. Every
 * occurrence has its own identity, so repeated citations return correctly.
 */
export function mountMarkerNavigation(
  text: HTMLElement,
  dialog: HTMLDialogElement,
  notice: HTMLElement,
  ports: MarkerNavigationPorts,
) {
  const view = mountMarkerDialog(dialog);
  let inspected: Inspected | undefined;

  const markerButton = (id: string) =>
    [...text.querySelectorAll<HTMLButtonElement>("[data-marker-id]")].find(
      (button) => button.dataset.markerId === id,
    );

  function back() {
    const from = inspected;
    inspected = undefined;
    if (!from) return;
    ports.restoreScroll(from.top, from.width);
    const button = markerButton(from.id);
    if (!button) return ports.focusReading();
    button.focus({ preventScroll: true });
    const box = button.getBoundingClientRect();
    if (box.top < 0 || box.bottom > window.innerHeight)
      button.scrollIntoView({ block: "center", behavior: "instant" });
  }

  text.addEventListener("click", (event) => {
    const target = event.target;
    const button =
      target instanceof Element
        ? target.closest<HTMLButtonElement>("button[data-marker-id]")
        : null;
    const chapter = ports.chapter();
    const id = button?.dataset.markerId;
    const marker = id ? chapterMarker(chapter, id) : undefined;
    if (!chapter || !marker) return;
    ports.remember();
    notice.textContent = "";
    inspected = {
      id: marker.id,
      kind: marker.kind,
      chapterId: chapter.id,
      top: window.scrollY,
      width: window.innerWidth,
    };
    view.open(marker, back);
  });

  return {
    /** While a marker is open, scrolling must not move the reading place. */
    get inspecting() {
      return inspected !== undefined;
    },
    /**
     * After the book reloads: show the open marker's newer content, or, if
     * the marker is gone, close it with a notice instead of opening another.
     */
    refreshed() {
      if (!inspected) return;
      const chapter = ports.chapter();
      const marker =
        chapter?.id === inspected.chapterId
          ? chapterMarker(chapter, inspected.id)
          : undefined;
      if (marker) {
        view.update(marker);
        inspected = {
          ...inspected,
          top: window.scrollY,
          width: window.innerWidth,
        };
        return;
      }
      const { kind } = inspected;
      inspected = undefined;
      view.dismiss();
      notice.textContent = removedMarkerNotice(kind);
      ports.focusReading();
    },
    clearNotice() {
      notice.textContent = "";
    },
  };
}
