import { chapterText, orderedChapters } from "./writing-book";
import type { EditingWorkspace } from "./editing-workspace";
import { mountRichWritingView } from "./rich-writing-view";
import type { ManuscriptDocument } from "../manuscript/content";
import type { TrackedAnchor } from "../manuscript";
import { countWords, proseOf } from "../manuscript/content";
import { mountWritingDialogs } from "./writing-dialogs";
import { mountChapterNotesView } from "../notes";
import { mountChapterOrganizationView } from "./chapter-organization-view";
import { mountBookDetailsView } from "./book-details-view";
import type { PictureLibrary } from "../media";
import { mountIdeaBoardView, mountMindMapView } from "../brainstorming";
import { mountCitationsPage } from "./citations-page";

export interface WritingDownloads {
  download(text: string): void;
  navigate(href: string): void;
}
export interface WritingView {
  hasUnsafeWork(): boolean;
  resume(): void;
  dispose(): void;
}

export function mountWritingView(
  root: HTMLElement,
  workspace: EditingWorkspace,
  files: WritingDownloads,
  pictures: PictureLibrary,
): WritingView {
  const session = workspace.session;
  const activeChapter = () =>
    session.hasActiveChapter ? session.activeChapter : undefined;
  root.innerHTML = `<header><nav><a class="bookshelf-link" href="/">Bookshelf</a></nav><p>THE NOVEL WAY</p><h1>My book</h1><nav><a href="/reader.html">Read book</a> <a href="/print.html">Print and PDF</a> <a href="/progress.html">Writing progress</a> <a href="/beta-reading.html">Beta Reading</a> <button type="button" id="open-citations" aria-pressed="false">Citations and references</button></nav></header>
    <section aria-label="Writing controls"><p id="ownership" aria-live="polite"></p><button id="takeover">Take editing control</button><button id="release">Release editing control</button><button id="refresh">Check for changes</button><button id="download">Download recovery copy</button><button id="download-saved" hidden>Download saved version</button></section>
    <section id="citations" aria-labelledby="citations-heading" hidden></section><div id="writing-page"><section id="book-details"></section><section id="chapter-organization" aria-label="Chapter organization"></section><section id="idea-board" aria-label="Idea board"></section><section id="mind-maps" aria-label="Mind maps"></section><div class="writing-columns"><section id="editor-region"></section><section id="notes-region" aria-label="Private chapter notes"></section></div>
    <section id="feature-error" hidden><h2>The editor could not be displayed</h2><p>Your draft and recovery controls remain available. Download a recovery copy or try opening the editor again.</p><button id="retry-editor">Retry editor</button></section></div>
    <section id="conflict" hidden aria-labelledby="conflict-title"><h2 id="conflict-title" tabindex="-1">Your draft needs recovery</h2><p>The saved version and your draft are separate. Download your draft before continuing with the saved version.</p><label for="draft-copy">Your unsaved draft</label><textarea id="draft-copy" readonly></textarea><label for="committed-copy">Committed chapter</label><textarea id="committed-copy" readonly></textarea><button id="use-saved">Download draft and use saved version</button><p id="conflict-message" aria-live="polite"></p></section>
    <p class="help">Writing is stored in this browser on this device. Keep recovery copies. Browser warnings cannot protect against every crash or shutdown.</p>`;
  function element<T extends HTMLElement>(selector: string): T {
    const value = root.querySelector<T>(selector);
    if (!value) throw new Error(`Writing control is missing: ${selector}`);
    return value;
  }
  const region = element<HTMLElement>("#editor-region");
  const fallback = element<HTMLElement>("#feature-error");
  const takeover = element<HTMLButtonElement>("#takeover");
  const release = element<HTMLButtonElement>("#release");
  const recovery = element<HTMLButtonElement>("#download");
  let timer: ReturnType<typeof setTimeout> | undefined;
  let rawDraft:
    | {
        bookId: string;
        chapterId: string;
        text: string;
        document: ManuscriptDocument;
        /** Editor-mapped passage attachments belonging to the draft. */
        anchors: TrackedAnchor[];
        /** Serialized chapter document the rejected draft was written over. */
        base: string;
      }
    | undefined;
  let richEditor: ReturnType<typeof mountRichWritingView> | undefined;
  const draftTargetMatches = () =>
    !rawDraft ||
    (rawDraft.bookId === session.state.book.id &&
      rawDraft.chapterId === activeChapter()?.id);
  let editorFailed = false;
  let leaving = false;
  let hadConflict = false;
  const scheduleSave = () => {
    clearTimeout(timer);
    if (session.state.status !== "failed")
      timer = setTimeout(() => {
        void session.flush();
      }, 300);
  };
  const notes = mountChapterNotesView(element("#notes-region"), {
    read: () => {
      const state = session.state;
      return {
        notes: state.book.notes.filter(
          (note) => note.chapterId === activeChapter()?.id,
        ),
        editable:
          session.hasActiveChapter &&
          state.access === "editable" &&
          !state.conflict,
        status: state.status,
        error: state.error,
        canUndo: session.canUndoNoteRemoval,
      };
    },
    add: () => session.addNote(),
    addPassage: () => {
      const anchor = richEditor?.selectionAnchor();
      return anchor ? session.addPassageNote(anchor) : undefined;
    },
    reattach: (id) => {
      const anchor = richEditor?.selectionAnchor();
      return !!anchor && session.reattachNote(id, anchor);
    },
    addPicture: () => {
      const anchor = richEditor?.selectedPictureAnchor();
      return anchor ? session.addPassageNote(anchor) : undefined;
    },
    reattachPicture: (id) => {
      const anchor = richEditor?.selectedPictureAnchor();
      return !!anchor && session.reattachNote(id, anchor);
    },
    reveal: (anchor) => richEditor?.reveal(anchor),
    edit: (id, title, body) => session.editNote(id, title, body),
    remove: (id) => session.removeNote(id),
    undo: () => session.undoNoteRemoval(),
    scheduleSave,
    draftChanged: () => refresh(),
  });
  const organization = mountChapterOrganizationView(
    element("#chapter-organization"),
    session,
    {
      scheduleSave,
      canChange: () =>
        rawDraft === undefined &&
        !editorFailed &&
        !richEditor?.hasUnsafeWork() &&
        !notes.hasUnsafeWork() &&
        !details.hasUnsafeWork(),
      draftChanged: () => refresh(),
    },
  );
  const brainstorming = () => {
    const { book, access, conflict, status, error } = session.state;
    return {
      book,
      chapters: orderedChapters(book).map(({ id, title }) => ({ id, title })),
      removedChapters: book.trash.map(({ chapter }) => ({
        id: chapter.id,
        title: chapter.title,
      })),
      editable: access === "editable" && !conflict,
      status,
      error,
    };
  };
  const retrySave = () => {
    void session.flush();
  };
  const board = mountIdeaBoardView(element("#idea-board"), {
    read: () => {
      const { book, ...rest } = brainstorming();
      return { ...rest, bookId: book.id, board: book.ideaBoard };
    },
    run: (command) => session.changeIdeaBoard(command),
    scheduleSave,
    retry: retrySave,
    draftChanged: () => refresh(),
  });
  const maps = mountMindMapView(element("#mind-maps"), {
    read: () => {
      const { book, ...rest } = brainstorming();
      return { ...rest, bookId: book.id, mindMaps: book.mindMaps };
    },
    run: (command) => session.changeMindMaps(command),
    scheduleSave,
    retry: retrySave,
    draftChanged: () => refresh(),
  });
  const citations = mountCitationsPage(element("#citations"), session, {
    writingPage: element("#writing-page"),
    opener: element("#open-citations"),
    scheduleSave,
    draftChanged: () => refresh(),
  });
  const details = mountBookDetailsView(element("#book-details"), session, {
    pictures,
    scheduleSave,
    canSwitch: () =>
      rawDraft === undefined &&
      !editorFailed &&
      !richEditor?.hasUnsafeWork() &&
      !notes.hasUnsafeWork() &&
      !organization.hasUnsafeWork(),
  });
  const hasUnsafeWork = () =>
    !leaving &&
    (editorFailed ||
      rawDraft !== undefined ||
      !!richEditor?.hasUnsafeWork() ||
      notes.hasUnsafeWork() ||
      details.hasUnsafeWork() ||
      organization.hasUnsafeWork() ||
      board.hasUnsafeWork() ||
      maps.hasUnsafeWork() ||
      citations.hasUnsafeWork() ||
      session.state.status !== "saved" ||
      !!session.state.conflict);
  const recover = () =>
    files.download(
      rawDraft === undefined &&
        !editorFailed &&
        !richEditor?.hasUnsafeWork() &&
        !notes.hasUnsafeWork() &&
        !details.hasUnsafeWork() &&
        !organization.hasUnsafeWork() &&
        !board.hasUnsafeWork() &&
        !maps.hasUnsafeWork() &&
        !citations.hasUnsafeWork()
        ? session.recoveryDownload()
        : JSON.stringify(
            {
              ...JSON.parse(session.recoveryDownload()),
              ...(editorFailed
                ? { unprocessedEditor: richEditor?.recoveryData() }
                : {}),
              ...(rawDraft === undefined
                ? {}
                : {
                    unprocessedText: rawDraft.text,
                    unprocessedDocument: rawDraft.document,
                    unprocessedAnchors: rawDraft.anchors,
                    unprocessedChapterId: rawDraft.chapterId,
                    unprocessedBookId: rawDraft.bookId,
                  }),
              ...(richEditor?.hasUnsafeWork()
                ? {
                    unprocessedPicture: richEditor.pictureDraft(),
                    unprocessedFootnote: richEditor.footnoteDraft(),
                  }
                : {}),
              ...(notes.hasUnsafeWork()
                ? { unprocessedNotes: notes.recoveryDraft() }
                : {}),
              ...(organization.hasUnsafeWork()
                ? { unprocessedChapterDetails: organization.recoveryDraft() }
                : {}),
              ...(details.hasUnsafeWork()
                ? { unprocessedMetadata: details.recoveryDraft() }
                : {}),
              ...(board.hasUnsafeWork()
                ? { unprocessedIdeaBoard: board.recoveryDraft() }
                : {}),
              ...(maps.hasUnsafeWork()
                ? { unprocessedMindMaps: maps.recoveryDraft() }
                : {}),
              ...(citations.hasUnsafeWork()
                ? { unprocessedCitations: citations.recoveryDraft() }
                : {}),
            },
            null,
            2,
          ),
    );
  const showError = (error: unknown) => {
    editorFailed = true;
    console.error(
      "Writing view failed",
      error instanceof Error ? error.name : "Unknown error",
    );
    region.hidden = true;
    fallback.hidden = false;
    const selector = root.querySelector<HTMLSelectElement>("#current-chapter");
    if (selector) selector.disabled = true;
    recovery.focus();
  };
  const dialogs = mountWritingDialogs(root, workspace, {
    hasUnsafeWork,
    recover,
    navigate: (href) => {
      leaving = true;
      try {
        files.navigate(href);
      } catch (error) {
        leaving = false;
        throw error;
      }
    },
    showError,
  });
  const render = () => {
    details.render();
    organization.render();
    notes.render();
    board.render();
    maps.render();
    citations.render();
    const state = session.state;
    element<HTMLElement>("h1").textContent = state.book.title;
    if (!draftTargetMatches()) {
      showError(
        new Error(
          "Download the rejected draft before editing a different book or chapter.",
        ),
      );
      return;
    }
    if (richEditor) {
      // A failed editor keeps its unprocessed draft until retry or recovery.
      if (!rawDraft && !editorFailed) richEditor.render();
      element<HTMLElement>("#editor-region h2").textContent =
        activeChapter()?.title ?? "No chapters";
      element<HTMLElement>("#save-status").textContent = notes.hasUnsafeWork()
        ? "Save failed"
        : richEditor.hasUnsafeWork()
          ? "Unsaved"
          : {
              saved: "Saved",
              unsaved: "Unsaved",
              saving: "Saving…",
              failed: "Save failed",
            }[state.status];
      element<HTMLElement>("#word-count").textContent =
        `${activeChapter() ? countWords(session.activeChapter.document) : 0} words`;
      element<HTMLElement>("#save-error").textContent = state.error ?? "";
      element<HTMLButtonElement>("#retry").hidden =
        state.status !== "failed" ||
        state.access !== "editable" ||
        !!state.conflict;
    }
    element<HTMLElement>("#ownership").textContent =
      state.access === "editable"
        ? "This tab controls editing."
        : "Read-only. Take editing control to write here; another tab may own editing.";
    takeover.hidden = state.access === "editable" || !!state.conflict;
    release.hidden = state.access !== "editable";
    release.disabled = hasUnsafeWork();
    element<HTMLButtonElement>("#download-saved").hidden =
      !state.conflict && !state.error;
    element<HTMLElement>("#conflict").hidden = !state.conflict;
    if (state.conflict) {
      element<HTMLTextAreaElement>("#draft-copy").value = chapterText(
        state.book,
        activeChapter()?.id,
      );
      element<HTMLTextAreaElement>("#committed-copy").value = chapterText(
        state.conflict.book,
        orderedChapters(state.conflict.book).some(
          (chapter) => chapter.id === activeChapter()?.id,
        )
          ? activeChapter()?.id
          : state.conflict.book.chapter?.id,
      );
      if (!hadConflict && !dialogs.navigationOpen())
        element<HTMLElement>("#conflict-title").focus();
    }
    hadConflict = !!state.conflict;
  };
  const refresh = () => {
    try {
      render();
    } catch (error) {
      showError(error);
    }
  };
  const buildEditor = () => {
    try {
      if (!draftTargetMatches())
        throw new Error(
          "The rejected draft belongs to a different book or chapter. Download it before reopening.",
        );
      if (
        rawDraft &&
        (session.state.access !== "editable" ||
          session.state.conflict ||
          rawDraft.base !== JSON.stringify(session.activeChapter.document))
      )
        throw new Error(
          "The chapter or editing control changed after your draft was rejected. Download the rejected draft before retrying.",
        );
      if (editorFailed && !rawDraft) richEditor?.applyFailedDraft();
      richEditor?.dispose();
      region.innerHTML = `<h2>Chapter 1</h2><div class="writing-meta"><p id="save-status" role="status" aria-live="polite"></p><p id="word-count"></p></div><div id="rich-editor"></div><p id="save-error" role="alert"></p><button id="retry" hidden>Retry save</button>`;
      richEditor = mountRichWritingView(element("#rich-editor"), session, {
        changed: (document, anchors) => {
          if (!session.hasActiveChapter) return;
          rawDraft = {
            bookId: session.state.book.id,
            chapterId: session.activeChapter.id,
            text: document.blocks.map(proseOf).join("\n"),
            document,
            anchors,
            base: JSON.stringify(session.activeChapter.document),
          };
          try {
            if (!draftTargetMatches())
              throw new Error(
                "The rejected draft cannot be applied to another chapter.",
              );
            session.editDocument(document, anchors);
            rawDraft = undefined;
            scheduleSave();
            refresh();
          } catch (error) {
            showError(error);
          }
        },
        failed: showError,
        preferencesChanged: scheduleSave,
        pictures,
        openCitations: (resume) => citations.open(resume),
      });
      if (rawDraft) session.editDocument(rawDraft.document, rawDraft.anchors);
      rawDraft = undefined;
      if (session.state.status === "unsaved") scheduleSave();
      element<HTMLButtonElement>("#retry").addEventListener("click", () => {
        void session.flush();
      });
      editorFailed = false;
      region.hidden = false;
      fallback.hidden = true;
      refresh();
    } catch (error) {
      showError(error);
    }
  };
  const unsubscribe = session.subscribe(refresh);
  recovery.addEventListener("click", () => {
    try {
      recover();
    } catch (error) {
      showError(error);
    }
  });
  element<HTMLButtonElement>("#download-saved").addEventListener(
    "click",
    () => {
      try {
        files.download(workspace.savedRecoveryDownload());
      } catch (error) {
        showError(error);
      }
    },
  );
  takeover.addEventListener("click", () => dialogs.takeover(takeover));
  release.addEventListener("click", () => {
    void workspace.release();
  });
  element<HTMLButtonElement>("#refresh").addEventListener("click", () => {
    void workspace.refresh();
  });
  element<HTMLButtonElement>("#retry-editor").addEventListener("click", () => {
    try {
      buildEditor();
      richEditor?.focus();
    } catch (error) {
      showError(error);
    }
  });
  element<HTMLButtonElement>("#use-saved").addEventListener("click", () => {
    try {
      recover();
      if (session.useCommittedAfterRecovery()) takeover.focus();
      else
        element<HTMLElement>("#conflict-message").textContent =
          "A save is still finishing. Try again when it settles.";
    } catch (error) {
      showError(error);
    }
  });
  // Leaving the workspace keeps the unsaved-work guard.
  for (const link of root.querySelectorAll<HTMLAnchorElement>("header nav a"))
    link.addEventListener("click", async (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
        return;
      event.preventDefault();
      try {
        await dialogs.navigate(link);
      } catch (error) {
        showError(error);
      }
    });
  buildEditor();
  return {
    hasUnsafeWork,
    resume: () => {
      leaving = false;
    },
    dispose: () => {
      clearTimeout(timer);
      unsubscribe();
      board.dispose();
      details.dispose();
      maps.dispose();
      richEditor?.dispose();
    },
  };
}
