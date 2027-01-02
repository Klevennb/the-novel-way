import {
  EDITOR_SHORTCUTS,
  describeShortcut,
  applePlatform as mac,
  openAnchoredEditor,
  type EditorShortcut,
  validatePaste,
  plainTextPaste,
  type ManuscriptDocument,
  type PictureAnchor,
  type RangeAnchor,
  type TrackedAnchor,
} from "../manuscript";
import type { PictureLibrary } from "../media";
import type { WritingSession } from "./writing-session";
import { ChapterHistories } from "./chapter-histories";
import type { ViewChoicesState } from "./view-choices";
import { mountWritingPreferencesView } from "./writing-preferences-view";
import { mountPicturePanel } from "./picture-panel-view";
import { markerDialogsMarkup, mountMarkerControls } from "./marker-controls";
import {
  bookCitations,
  bookMarkerStyle,
  orderedChapters,
} from "./writing-book";

/** Show a control's shortcut on hover and to assistive technology. */
const hasShortcut = (kind: string): kind is EditorShortcut =>
  kind in EDITOR_SHORTCUTS;
function describeKeys(button: HTMLButtonElement, kind: string, label: string) {
  if (!hasShortcut(kind)) return;
  const keys = describeShortcut(kind, mac);
  button.title = `${label} (${keys.text})`;
  button.setAttribute("aria-keyshortcuts", keys.aria);
}

/**
 * The formatting toolbar in four named groups, so it reads and wraps as
 * text style and history on the first row, then block type and insertions.
 * The footnote and citation buttons join the Insert group from the marker
 * controls.
 */
const TOOLBAR_GROUPS = [
  "Text style",
  "History",
  "Block type",
  "Insert",
] as const;
type ToolbarGroup = (typeof TOOLBAR_GROUPS)[number];
const TOOLBAR_BUTTONS: readonly (readonly [string, string, ToolbarGroup])[] = [
  ["bold", "Bold", "Text style"],
  ["italic", "Italic", "Text style"],
  ["paragraph", "Paragraph", "Block type"],
  ["heading1", "Heading 1", "Block type"],
  ["heading2", "Heading 2", "Block type"],
  ["heading3", "Heading 3", "Block type"],
  ["quotation", "Quotation", "Block type"],
  ["scene-break", "Scene break", "Insert"],
  ["undo", "Undo", "History"],
  ["redo", "Redo", "History"],
];

/** Room kept above the caret for the sticky save bar (7rem at 16px). */
const SAVE_BAR_CLEARANCE_PX = 112;

type RichSession = Extract<
  ReturnType<typeof openAnchoredEditor>,
  { kind: "editable" }
>["session"];
export function mountRichWritingView(
  root: HTMLElement,
  session: WritingSession,
  ports: {
    changed(document: ManuscriptDocument, anchors: TrackedAnchor[]): void;
    failed(error: unknown): void;
    preferencesChanged(): void;
    pictures: PictureLibrary;
    /** Open the Citations and references page; `resume` runs on return. */
    openCitations(resume: () => void): void;
    /** Show a passage's note; `focus` moves focus to it. */
    openNote(id: string, focus: boolean): void;
    /** This device's view choices, smart punctuation among them. */
    choices: ViewChoicesState;
  },
) {
  root.innerHTML = `<div role="group" aria-label="Formatting controls"></div><div id="writing-preferences"></div><div id="chapter-text"></div><section id="picture-panel" aria-label="Pictures"></section><dialog aria-labelledby="paste-title"><h2 id="paste-title">Unsupported pasted content</h2><p>The paste contains elements or styling this editor cannot preserve. Your manuscript has not changed. Paste its plain text or cancel.</p><button data-plain data-main>Paste plain text</button><button data-cancel>Cancel paste</button></dialog>${markerDialogsMarkup}`;
  const host = root.querySelector<HTMLElement>("#chapter-text");
  const toolbar = root.querySelector<HTMLElement>('[role="group"]');
  const dialog = root.querySelector<HTMLDialogElement>("dialog");
  const preferencesRoot = root.querySelector<HTMLElement>(
    "#writing-preferences",
  );
  const picturesRoot = root.querySelector<HTMLElement>("#picture-panel");
  if (!host || !toolbar || !dialog || !preferencesRoot || !picturesRoot)
    throw new Error("Missing editor controls");
  const preferences = mountWritingPreferencesView(
    preferencesRoot,
    session,
    ports,
  );
  let editor: RichSession | undefined;
  let unmount: (() => void) | undefined;
  let key = "";
  let identity = "";
  const histories = new ChapterHistories<RichSession>();
  let wasEditable = false;
  const canEdit = () =>
    session.state.access === "editable" &&
    !session.state.conflict &&
    session.hasActiveChapter;
  const pictures = mountPicturePanel(picturesRoot, {
    editor: () => editor,
    identity: () => identity,
    editable: canEdit,
    newId: () => crypto.randomUUID(),
    library: ports.pictures,
  });
  // The editor restores its own selection; the element alone would not.
  const focusText = () =>
    editor
      ? editor.focus()
      : host.querySelector<HTMLElement>('[role="textbox"]')?.focus();
  const markers = mountMarkerControls(root, {
    editor: () => editor,
    identity: () => identity,
    editable: canEdit,
    hasChapter: () => session.hasActiveChapter,
    citations: () => bookCitations(session.state.book),
    focusEditor: focusText,
    addCitation: ports.openCitations,
    failed: ports.failed,
  });
  let pending = "";
  let pendingIdentity = "";
  const buttons = new Map<string, HTMLButtonElement>();
  function updateControls() {
    if (!editor) return;
    const state = editor.controls();
    for (const [kind, button] of buttons) {
      button.disabled =
        session.state.access !== "editable" ||
        !!session.state.conflict ||
        !session.hasActiveChapter;
      if (kind === "bold" || kind === "italic")
        button.setAttribute("aria-pressed", String(state[kind]));
      if (kind === "paragraph" || kind === "quotation")
        button.setAttribute("aria-pressed", String(state.block === kind));
      if (kind.startsWith("heading"))
        button.setAttribute(
          "aria-pressed",
          String(
            state.block === "heading" && state.level === Number(kind.at(-1)),
          ),
        );
      if (kind === "undo") button.disabled ||= !state.canUndo;
      if (kind === "redo") button.disabled ||= !state.canRedo;
    }
    markers.update();
  }
  const groups = new Map<ToolbarGroup, HTMLElement>();
  for (const name of TOOLBAR_GROUPS) {
    const group = document.createElement("div");
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", name);
    toolbar.append(group);
    groups.set(name, group);
  }
  for (const [kind, label, groupName] of TOOLBAR_BUTTONS) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.addEventListener("mousedown", (event) => event.preventDefault());
    button.addEventListener("click", () => {
      try {
        if (kind === "undo") editor?.undo();
        else if (kind === "redo") editor?.redo();
        else if (kind.startsWith("heading"))
          editor?.format(
            "heading",
            kind === "heading1" ? 1 : kind === "heading2" ? 2 : 3,
          );
        else if (
          kind === "bold" ||
          kind === "italic" ||
          kind === "paragraph" ||
          kind === "quotation" ||
          kind === "scene-break"
        )
          editor?.format(kind);
        updateControls();
      } catch (error) {
        ports.failed(error);
      }
    });
    describeKeys(button, kind, label);
    groups.get(groupName)?.append(button);
    buttons.set(kind, button);
  }
  const [footnoteButton] = markers.buttons;
  describeKeys(footnoteButton, "footnote", "Insert or open footnote");
  groups.get("Insert")?.append(...markers.buttons);
  const closePaste = () => {
    pending = "";
    dialog.close();
    host.querySelector<HTMLElement>('[role="textbox"]')?.focus();
  };
  dialog.addEventListener("cancel", () => {
    pending = "";
  });
  dialog.querySelector("[data-cancel]")?.addEventListener("click", closePaste);
  dialog.querySelector("[data-plain]")?.addEventListener("click", () => {
    try {
      if (
        pendingIdentity !== identity ||
        session.state.access !== "editable" ||
        session.state.conflict
      )
        throw new Error(
          "Editing control changed. Cancel and paste again after recovering your draft.",
        );
      if (pending) editor?.paste(plainTextPaste(pending));
      closePaste();
    } catch (error) {
      dialog.close();
      ports.failed(error);
    }
  });
  return {
    render() {
      preferences.render();
      const editable = canEdit();
      const controlChanged = editable !== wasEditable;
      wasEditable = editable;
      if (controlChanged) histories.clear();
      if (!session.hasActiveChapter) {
        histories.clear();
        unmount?.();
        editor = undefined;
        unmount = undefined;
        host.hidden = toolbar.hidden = picturesRoot.hidden = true;
        return;
      }
      host.hidden = toolbar.hidden = picturesRoot.hidden = false;
      const chapter = session.activeChapter;
      const nextIdentity = `${session.state.book.id}/${chapter.id}`;
      const nextKey = JSON.stringify(chapter.document);
      if (
        !editor ||
        nextIdentity !== identity ||
        nextKey !== key ||
        controlChanged
      ) {
        if (dialog.open) closePaste();
        unmount?.();
        const kept = histories.take(nextIdentity, nextKey);
        if (
          editor &&
          editable &&
          !controlChanged &&
          identity !== nextIdentity &&
          orderedChapters(session.state.book).some(
            (c) => identity === `${session.state.book.id}/${c.id}`,
          )
        ) {
          histories.remember(identity, key, editor);
        }
        if (kept) editor = kept;
        else {
          const opened = openAnchoredEditor(
            chapter.document,
            session.passageAnchors,
          );
          if (opened.kind !== "editable") throw new Error(opened.reason);
          editor = opened.session;
        }
        identity = nextIdentity;
        key = nextKey;
        unmount = editor.mount(
          host,
          () => {
            if (!editor) return;
            const { document, notes } = editor.read();
            const next = JSON.stringify(document);
            if (next !== key) {
              key = next;
              ports.changed(document, notes);
            }
            updateControls();
            pictures.render();
          },
          {
            label: "Chapter text",
            onError: ports.failed,
            pictureSource: (assetId) => ports.pictures.display(assetId),
            onFootnote: (id) => markers.open(id),
            onNote: ports.openNote,
            // The same choice as the toolbar button, and refused when it is.
            onInsertFootnote: () => footnoteButton.click(),
            topClearance: SAVE_BAR_CLEARANCE_PX,
            typingRoom: true,
            smartPunctuation: () => ports.choices.get().smartPunctuation,
            onPaste: (html, text) => {
              const paste = validatePaste(html, text);
              if (paste.kind === "supported") editor?.paste(paste.document);
              else {
                pending = paste.text;
                pendingIdentity = identity;
                const plain =
                  dialog.querySelector<HTMLButtonElement>("[data-plain]");
                if (plain) plain.disabled = pending.length === 0;
                dialog.showModal();
              }
            },
          },
        );
      }
      // Creation, reattachment and removal happen outside the editor.
      editor.placeNotes(session.passageAnchors);
      editor.setMarkerStyle(bookMarkerStyle(session.state.book));
      editor.setEditable(
        session.state.access === "editable" && !session.state.conflict,
      );
      updateControls();
      pictures.render();
    },
    /** The selected chapter text, for attaching a note. */
    selectionAnchor(): RangeAnchor | undefined {
      return editor?.selectionAnchor();
    },
    /** The selected picture, for attaching a note. */
    selectedPictureAnchor(): PictureAnchor | undefined {
      return editor?.selectedPictureAnchor();
    },
    reveal(anchor: RangeAnchor | PictureAnchor) {
      editor?.reveal(anchor);
    },
    /** Picture or footnote text typed but not applied, or a picture being stored. */
    hasUnsafeWork: () => pictures.hasUnsafeWork() || markers.hasUnsafeWork(),
    pictureDraft: () => pictures.recoveryDraft(),
    footnoteDraft: () => markers.footnoteDraft(),
    focus: focusText,
    cursor: () => editor?.cursor(),
    placeCursor(cursor: { anchor: number; head: number }, reveal: boolean) {
      editor?.placeCursor(cursor, reveal);
    },
    applyFailedDraft() {
      if (!editor) return;
      const chapter = session.hasActiveChapter
        ? session.activeChapter
        : undefined;
      if (!chapter || `${session.state.book.id}/${chapter.id}` !== identity)
        throw new Error(
          "Download the rejected editor draft before changing chapters.",
        );
      const { document, notes } = editor.read();
      const current = JSON.stringify(chapter.document);
      if (JSON.stringify(document) === current) return;
      if (
        key !== current ||
        session.state.access !== "editable" ||
        session.state.conflict
      )
        throw new Error(
          "The chapter or editing control changed after the editor failed. Download the rejected editor draft before retrying.",
        );
      session.editDocument(document, notes);
    },
    recoveryData() {
      return { identity, editor: editor?.recoveryData() };
    },
    dispose() {
      histories.clear();
      unmount?.();
      dialog.close();
      markers.dispose();
      pictures.dispose();
    },
  };
}
