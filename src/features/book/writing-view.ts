import { chapterText } from "./writing-book";
import { WritingSession, type WritingState } from "./writing-session";
import { countWords } from "../manuscript";

export interface WritingDownloads {
  download(text: string): void;
}

export function mountWritingView(
  root: HTMLElement,
  session: WritingSession,
  files: WritingDownloads,
): void {
  root.innerHTML = `<header><p>THE NOVEL WAY</p><h1>My book</h1></header>
    <section aria-labelledby="chapter-heading"><h2 id="chapter-heading">Chapter 1</h2>
    <div class="writing-meta"><p role="status" aria-live="polite"></p><p id="word-count"></p></div>
    <label for="chapter-text">Chapter text</label><textarea id="chapter-text" spellcheck="true"></textarea>
    <p id="save-error" role="alert"></p><button id="retry" hidden>Retry save</button>
    <button id="download">Download recovery copy</button>
    <p class="help">Writing is saved in this browser on this device. Keep a recovery copy before clearing browser data.</p></section>`;
  const editor = root.querySelector<HTMLTextAreaElement>("textarea");
  const status = root.querySelector<HTMLElement>('[role="status"]');
  const words = root.querySelector<HTMLElement>("#word-count");
  const error = root.querySelector<HTMLElement>("#save-error");
  const retry = root.querySelector<HTMLButtonElement>("#retry");
  if (!editor || !status || !words || !error || !retry)
    throw new Error("Writing controls are missing.");
  editor.value = chapterText(session.state.book);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const refresh = () => {
    const state: WritingState = session.state;
    status.textContent = {
      saved: "Saved",
      unsaved: "Unsaved",
      saving: "Saving…",
      failed: "Save failed",
    }[state.status];
    words.textContent = `${countWords(state.book.chapter.document)} words`;
    error.textContent =
      state.status === "failed"
        ? `${state.error} Your latest text is still here. Retry saving or download a recovery copy.`
        : "";
    retry.hidden = state.status !== "failed";
  };
  session.subscribe(refresh);
  editor.addEventListener("input", () => {
    session.edit(editor.value);
    clearTimeout(timer);
    if (session.state.status !== "failed")
      timer = setTimeout(() => {
        void session.flush();
      }, 300);
  });
  retry.addEventListener("click", () => {
    void session.flush();
  });
  root
    .querySelector("#download")
    ?.addEventListener("click", () =>
      files.download(session.recoveryDownload()),
    );
  refresh();
}
