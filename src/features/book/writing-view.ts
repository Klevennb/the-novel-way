import { orderedChapters } from "./writing-book";
import { mountConflictView } from "./conflict-view";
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
import { createAutosave } from "./autosave";
import {
  renderSaveBar,
  saveStatusLabel,
  trackSaveBarHeight,
} from "./save-bar-view";
import { writingPageMarkup } from "./writing-page-markup";
import { mountChapterSwitcher } from "./chapter-switcher-view";
import { mountEmptyManuscript } from "./empty-manuscript-view";
import { forgetfulPlaces, type WritingPlaces } from "./writing-place";
import { createPlaceMemory } from "./place-memory";
import { withUnprocessedDrafts } from "./writing-recovery";
import {
  createViewChoices,
  forgetfulChoices,
  type ViewChoiceStore,
} from "./view-choices";
import { mountFocusMode } from "./focus-mode";
import { renderGoalLine } from "./goal-line-view";

export interface WritingDownloads {
  download(text: string, fileName: string): void;
  navigate(href: string): void;
}
export interface WritingView {
  hasUnsafeWork(): boolean;
  /** Remember the chapter, cursor and scroll position on this device. */
  rememberPlace(): void;
  resume(): void;
  dispose(): void;
}

export function mountWritingView(
  root: HTMLElement,
  workspace: EditingWorkspace,
  files: WritingDownloads,
  pictures: PictureLibrary,
  places: WritingPlaces = forgetfulPlaces,
  viewChoices: ViewChoiceStore = forgetfulChoices,
): WritingView {
  const session = workspace.session;
  const activeChapter = () =>
    session.hasActiveChapter ? session.activeChapter : undefined;
  root.innerHTML = writingPageMarkup;
  function element<T extends HTMLElement>(selector: string): T {
    const value = root.querySelector<T>(selector);
    if (!value) throw new Error(`Writing control is missing: ${selector}`);
    return value;
  }
  const region = element<HTMLElement>("#editor-region");
  const editorHost = element<HTMLElement>("#editor-host");
  const fallback = element<HTMLElement>("#feature-error");
  const takeover = element<HTMLButtonElement>("#takeover");
  const release = element<HTMLButtonElement>("#release");
  const recovery = element<HTMLButtonElement>("#download");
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
  const renderConflict = mountConflictView(element("#conflict"));
  const choices = createViewChoices(viewChoices);
  const untrackSaveBar = trackSaveBarHeight(root);
  // Saving resumes after a failure: on the next change, and on a backoff.
  const autosave = createAutosave(session, () => refresh());
  const scheduleSave = () => autosave.schedule();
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
  /** What holds chapter changes back, named so the author can act on it. */
  function chapterBlocker(): string | undefined {
    if (rawDraft !== undefined || editorFailed)
      return "The chapter text could not be saved. Retry it, or download a recovery copy, before changing chapters.";
    if (richEditor?.hasUnsafeWork())
      return "Finish or cancel the picture or footnote you are adding before changing chapters.";
    if (notes.hasUnsafeWork())
      return "A private note could not be saved. Download a recovery copy before changing chapters.";
    return undefined;
  }
  const organization = mountChapterOrganizationView(
    element("#chapter-organization"),
    session,
    {
      scheduleSave,
      blocker: () => chapterBlocker(),
      draftChanged: () => refresh(),
      open: (chapterId, focusText) => switcher.open(chapterId, focusText),
      choose: (chapterId) => switcher.choose(chapterId),
    },
  );
  const empty = mountEmptyManuscript(element("#empty-manuscript"), session, {
    create: () => organization.create("Chapter 1"),
    showTrash: () => organization.showTrash(),
  });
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
    void autosave.retryNow();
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
    choices,
    draftChanged: () => refresh(),
  });
  /** Page forms whose entries cannot be saved yet, in page order. */
  const pendingForms = () =>
    [...details.pending(), organization.pending()].filter(
      (form) => form !== undefined,
    );
  const citationsPage = element<HTMLElement>("#citations");
  const focus = mountFocusMode(
    root,
    element("#focus-mode"),
    choices,
    () => !editorFailed && citationsPage.hidden && session.hasActiveChapter,
  );
  // The save bar names a waiting form; this goes to it, out of focus mode.
  element("#show-pending").addEventListener("click", () => {
    focus.leave();
    pendingForms()[0]?.show();
  });
  // Return to the chapter, cursor and scroll position of the last visit.
  const place = createPlaceMemory(session, places, {
    cursor: () => richEditor?.cursor(),
    placeCursor: (cursor, reveal) => richEditor?.placeCursor(cursor, reveal),
    usable: () => !editorFailed,
    scrollY: () => root.ownerDocument.defaultView?.scrollY ?? 0,
  });
  const switcher = mountChapterSwitcher(element("#chapter-switcher"), session, {
    canSwitch: () =>
      rawDraft === undefined &&
      !editorFailed &&
      !richEditor?.hasUnsafeWork() &&
      !notes.hasUnsafeWork(),
    settle: () => organization.settle(),
    leaving: place.remember,
    // The new chapter's text takes focus, at its remembered cursor.
    opened: (focusText) => {
      place.returnToCursor(focusText);
      if (focusText) richEditor?.focus();
    },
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
  const editorDrafts = () =>
    richEditor?.hasUnsafeWork()
      ? {
          unprocessedPicture: richEditor.pictureDraft(),
          unprocessedFootnote: richEditor.footnoteDraft(),
        }
      : {};
  // Every draft that is not yet in the session goes into the recovery copy.
  const recover = () =>
    files.download(
      withUnprocessedDrafts(session.recoveryDownload(), {
        unprocessedEditor: editorFailed
          ? richEditor?.recoveryData()
          : undefined,
        ...(rawDraft && {
          unprocessedText: rawDraft.text,
          unprocessedDocument: rawDraft.document,
          unprocessedAnchors: rawDraft.anchors,
          unprocessedChapterId: rawDraft.chapterId,
          unprocessedBookId: rawDraft.bookId,
        }),
        ...editorDrafts(),
        unprocessedNotes: notes.hasUnsafeWork()
          ? notes.recoveryDraft()
          : undefined,
        unprocessedChapterDetails: organization.recoveryDraft(),
        unprocessedMetadata: details.hasUnsafeWork()
          ? details.recoveryDraft()
          : undefined,
        unprocessedIdeaBoard: board.hasUnsafeWork()
          ? board.recoveryDraft()
          : undefined,
        unprocessedMindMaps: maps.hasUnsafeWork()
          ? maps.recoveryDraft()
          : undefined,
        unprocessedCitations: citations.hasUnsafeWork()
          ? citations.recoveryDraft()
          : undefined,
      }),
      session.recoveryFileName(),
    );
  const showError = (error: unknown) => {
    editorFailed = true;
    console.error(
      "Writing view failed",
      error instanceof Error ? error.name : "Unknown error",
    );
    region.hidden = true;
    fallback.hidden = false;
    focus.render();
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
    focusEditor: () => richEditor?.focus(),
  });
  const render = () => {
    details.render();
    switcher.render();
    organization.render();
    empty.render();
    notes.render();
    board.render();
    maps.render();
    citations.render();
    const state = session.state;
    element<HTMLElement>("h1").textContent = state.book.title;
    focus.render();
    renderGoalLine(element("#goal-line"), session, choices.get().goalLine);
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
      element<HTMLElement>("#chapter-heading").textContent =
        activeChapter()?.title ?? "No chapters";
    }
    renderSaveBar(root, {
      label: saveStatusLabel(state.status, {
        notesFailed: notes.hasUnsafeWork(),
        editorUnsaved: !!richEditor?.hasUnsafeWork(),
        formsPending: pendingForms().length > 0,
      }),
      words: activeChapter() ? countWords(session.activeChapter.document) : 0,
      state,
      retrying: autosave.retrying,
      pendingForms: pendingForms().map((form) => form.name),
    });
    const readOnly = state.access !== "editable";
    const ownership = element<HTMLElement>("#ownership");
    const notice = readOnly
      ? "Read-only. Another tab or window may be editing this book, so nothing typed here is saved. Take editing control to write here."
      : "This tab controls editing.";
    if (ownership.textContent !== notice) ownership.textContent = notice;
    element<HTMLElement>("#access-notice").dataset.access = readOnly
      ? "read-only"
      : "editable";
    element<HTMLElement>("#writing-page").dataset.access = readOnly
      ? "read-only"
      : "editable";
    takeover.hidden = !readOnly || !!state.conflict;
    // Handing control back matters only to another tab of this book. The
    // Bookshelf link still hands it back, so the book can go to Trash.
    release.hidden = readOnly || !workspace.otherTabsOpen;
    release.disabled = hasUnsafeWork();
    const chapter = state.conflict ? activeChapter() : undefined;
    renderConflict(
      state.conflict,
      chapter?.id,
      rawDraft?.document ?? chapter?.document,
    );
    if (state.conflict && !hadConflict && !dialogs.navigationOpen())
      element<HTMLElement>("#conflict-title").focus();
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
      editorHost.innerHTML = `<div id="rich-editor"></div>`;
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
        // A note opens beside the text, so focus mode gives way to it.
        openNote: (id, focusNote) => {
          focus.leave();
          notes.open(id, focusNote);
        },
      });
      if (rawDraft) session.editDocument(rawDraft.document, rawDraft.anchors);
      rawDraft = undefined;
      if (session.state.status === "unsaved") scheduleSave();
      editorFailed = false;
      region.hidden = false;
      fallback.hidden = true;
      refresh();
    } catch (error) {
      showError(error);
    }
  };
  const unsubscribe = session.subscribe(refresh);
  const unwatchTabs = workspace.watchTabs(refresh);
  const unwatchChoices = choices.subscribe(refresh);
  const retry = element<HTMLButtonElement>("#retry");
  retry.addEventListener("click", async () => {
    await autosave.retryNow();
    const { activeElement, body } = root.ownerDocument;
    if (activeElement !== body && activeElement !== retry) return;
    if (session.state.status === "saved" && session.state.access === "editable")
      richEditor?.focus();
  });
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
        files.download(
          workspace.savedRecoveryDownload(),
          session.recoveryFileName("saved version"),
        );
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
  for (const link of root.querySelectorAll<HTMLAnchorElement>("header a"))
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
  element<HTMLAnchorElement>(".skip-link").addEventListener(
    "click",
    (event) => {
      event.preventDefault();
      richEditor?.focus();
    },
  );
  buildEditor();
  // Focus first: placing the caret can scroll, and the remembered view wins.
  // Without one, the page scrolls to the remembered cursor instead.
  const scrollY = place.openingScroll();
  place.returnToCursor(scrollY === undefined);
  richEditor?.focus();
  if (scrollY !== undefined)
    root.ownerDocument.defaultView?.scrollTo(0, scrollY);
  return {
    hasUnsafeWork,
    rememberPlace: place.remember,
    resume: () => {
      leaving = false;
    },
    dispose: () => {
      place.remember();
      autosave.dispose();
      untrackSaveBar();
      unsubscribe();
      unwatchTabs();
      unwatchChoices();
      focus.dispose();
      board.dispose();
      details.dispose();
      maps.dispose();
      richEditor?.dispose();
    },
  };
}
