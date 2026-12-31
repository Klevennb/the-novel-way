import { citationDetails } from "../citations";
import { setLiveText } from "../../shared/ui/live-text";
import {
  chapterLabel,
  isTitleOnly,
  markerName,
  renderChapter,
  type PictureDisplay,
  type ReaderMarker,
} from "../reader";
import {
  chapterMarkers,
  roundSummary,
  type PreparedChapter,
  type PreparedRound,
} from "./prepared-round";
import {
  absentMessage,
  roundMessages,
  summaryMessage,
  unavailableMessage,
} from "./round-markup";

/** How a preview names its parts and describes its copy. */
export interface PreviewOptions {
  /** The prefix of the section's element IDs, as in `previewBody`. */
  prefix: string;
  summary(counts: ReturnType<typeof roundSummary>): string;
  unavailable(count: number): string;
}
const LOCAL_PREVIEW: PreviewOptions = {
  prefix: "round",
  summary: summaryMessage,
  unavailable: unavailableMessage,
};

export interface PreviewView {
  show(round: PreparedRound): void;
  /** Forget checked picture files, such as after the book changes. */
  forgetPictures(): void;
}

const MISSING_SOURCE =
  "This source is no longer in the book's citations, so readers would not see its details.";

function markerEntry(marker: ReaderMarker, prefix: string): HTMLLIElement {
  const item = document.createElement("li");
  item.id = `${prefix}-marker-${marker.id}`;
  item.tabIndex = -1;
  const name = document.createElement("p");
  name.className = "round-marker-name";
  name.textContent = `${marker.label} · ${markerName(marker)}`;
  item.append(name);
  if (marker.kind === "footnote")
    for (const line of marker.body.split("\n")) {
      const paragraph = document.createElement("p");
      paragraph.textContent = line;
      item.append(paragraph);
    }
  else if (marker.citation)
    item.append(...citationDetails(marker.citation, "h5"));
  else {
    const missing = document.createElement("p");
    missing.textContent = MISSING_SOURCE;
    item.append(missing);
  }
  return item;
}

/** The prepared copy as readers would see it, one chapter at a time. */
export function mountRoundPreview(
  section: HTMLElement,
  pictures: PictureDisplay,
  options: PreviewOptions = LOCAL_PREVIEW,
): PreviewView {
  const { prefix } = options;
  const find = <T extends HTMLElement>(selector: string): T => {
    const found = section.querySelector<T>(selector);
    if (!found) throw new Error(`Preview control is missing: ${selector}`);
    return found;
  };
  const contents = find<HTMLElement>(".round-preview-contents");
  const article = find<HTMLElement>(`#${prefix}-chapter`);
  const heading = find<HTMLHeadingElement>(`#${prefix}-chapter-title`);
  const text = find<HTMLElement>(".round-text");
  const markers = find<HTMLElement>(".round-markers");
  const chapterProblems = find<HTMLElement>(`#${prefix}-chapter-problems`);
  const unavailable = find<HTMLElement>(`#${prefix}-unavailable`);
  /** Whether each stored picture's file can be shown, checked once per book. */
  let available = new Map<string, Promise<boolean>>();
  let round: PreparedRound | undefined;
  let shown = "";
  let chapterId: string | undefined;
  let request = 0;

  // A marker in the preview leads to its entry below the chapter.
  text.addEventListener("click", (event) => {
    const target = event.target;
    const button =
      target instanceof Element
        ? target.closest<HTMLButtonElement>("button[data-marker-id]")
        : null;
    if (!button?.dataset.markerId) return;
    document
      .getElementById(`${prefix}-marker-${button.dataset.markerId}`)
      ?.focus();
  });

  const isAvailable = (assetId: string) => {
    let check = available.get(assetId);
    if (!check) {
      check = pictures.display(assetId).then(
        (shown) => shown !== undefined,
        () => false,
      );
      available.set(assetId, check);
    }
    return check;
  };

  async function checkPictures(current: PreparedRound, at: number) {
    const results = await Promise.all(current.assetIds.map(isAvailable));
    if (at !== request) return;
    const message = options.unavailable(results.filter((ok) => !ok).length);
    setLiveText(unavailable, message);
    unavailable.hidden = !message;
  }

  function showChapter(chapter: PreparedChapter, focus: boolean) {
    chapterId = chapter.id;
    article.hidden = false;
    heading.textContent = chapterLabel(chapter.title, chapter.position);
    find<HTMLElement>(`#${prefix}-chapter-empty`).hidden =
      !isTitleOnly(chapter);
    let problems = 0;
    chapterProblems.hidden = true;
    const at = request;
    void renderChapter(text, chapter, pictures, () => {
      if (at !== request || chapterId !== chapter.id) return;
      problems++;
      setLiveText(
        chapterProblems,
        `${problems === 1 ? "1 picture" : `${problems} pictures`} in this chapter cannot be shown. Each one is marked where it belongs.`,
      );
      chapterProblems.hidden = false;
    });
    const entries = chapterMarkers(chapter).map((marker) =>
      markerEntry(marker, prefix),
    );
    markers.querySelector("ol")?.replaceChildren(...entries);
    markers.hidden = !entries.length;
    for (const button of contents.querySelectorAll("button"))
      if (button.dataset.chapterId === chapter.id)
        button.setAttribute("aria-current", "true");
      else button.removeAttribute("aria-current");
    if (focus) heading.focus();
  }

  function renderContents(current: PreparedRound) {
    const items = current.chapters.map((chapter) => {
      const item = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.chapterId = chapter.id;
      button.textContent = chapterLabel(chapter.title, chapter.position);
      button.addEventListener("click", () => {
        request++;
        showChapter(chapter, true);
        void checkPictures(current, request);
      });
      item.append(button);
      return item;
    });
    contents.querySelector("ol")?.replaceChildren(...items);
    contents.hidden = !items.length;
  }

  return {
    show(next) {
      const key = JSON.stringify(next);
      if (key === shown) return;
      shown = key;
      round = next;
      const at = ++request;
      find<HTMLElement>(`#${prefix}-absent`).textContent = absentMessage(
        next.absent,
      );
      setLiveText(
        find<HTMLElement>(`#${prefix}-summary`),
        next.chapters.length
          ? options.summary(roundSummary(next))
          : roundMessages.noSelection,
      );
      renderContents(next);
      const chapter =
        next.chapters.find((item) => item.id === chapterId) ?? next.chapters[0];
      if (chapter) showChapter(chapter, false);
      else {
        chapterId = undefined;
        article.hidden = true;
        text.replaceChildren();
      }
      void checkPictures(next, at);
    },
    forgetPictures() {
      available = new Map();
      if (round) shown = "";
    },
  };
}
