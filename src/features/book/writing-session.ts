import { bookFileName } from "./book-file-names";
import {
  withCover,
  withMarkerStyle,
  bookMarkerStyle,
  chapterText,
  editWritingBook,
  editWritingDocument,
  orderedChapters,
  reportingDate,
  type SavedWritingBook,
  type WritingBook,
  type WritingPorts,
  type WritingRepository,
} from "./writing-book";
import { openWritingBook } from "./writing-validation";
import { WritingConflictError } from "./writing-control";
import { saveFailureMessage } from "./save-failure";
import {
  createChapterNote,
  createPassageNote,
  reattachNote,
  reconcileAnchor,
  trackedPassages,
  type BookNote,
} from "../notes";
import { changeChapters, type ChapterCommand } from "./chapter-commands";
import { bookMetadataSchema, writingGoalSchema } from "./onboarding";
import { manuscriptWords, goalSummary, todaysWords } from "./writing-goal";

import { changeIdeaBoard } from "./idea-board-change";
import { changeMindMaps } from "./mind-map-change";
import { changeCitations, type BookCitationChange } from "./citation-change";
import type { CitationCommand } from "../citations/content";
import type { MarkerStyle } from "../manuscript/content";
import { recoverChapter } from "./chapter-recovery";
import { expiredTrash, purgeTrash } from "./trash-retention";
import type { IdeaBoardCommand, MindMapAction } from "../brainstorming/content";

import { writingPreferencesSchema } from "./writing-preferences";

export type SaveStatus = "saved" | "unsaved" | "saving" | "failed";
export interface WritingState {
  status: SaveStatus;
  book: WritingBook;
  error?: string;
  access: "editable" | "read-only";
  conflict?: SavedWritingBook;
}

export class WritingSession {
  private current: WritingState;
  /** A frozen copy of `current`, shared by readers until the next publish. */
  private snapshot?: WritingState;
  private revision: number;
  private readonly queue: { book: WritingBook; editedChapterId?: string }[] =
    [];
  private running?: Promise<void>;
  private readonly listeners = new Set<() => void>();
  private readonly recoveredDrafts: WritingBook[] = [];
  private readonly removedNotes: BookNote[] = [];
  private selectedChapterId?: string;

  constructor(
    saved: SavedWritingBook,
    private readonly repository: WritingRepository,
    private readonly ports: WritingPorts,
    editable = true,
  ) {
    const opened = openWritingBook(saved);
    if (opened.kind !== "editable")
      throw new Error(
        "This book cannot be edited safely. Preserve a recovery copy before continuing.",
      );
    this.revision = saved.revision;
    this.current = {
      status: "saved",
      book: structuredClone(opened.saved.book),
      access: editable ? "editable" : "read-only",
    };
  }
  /**
   * The current state as a deeply frozen copy. Views read it many times per
   * keystroke, so one copy is shared until the state changes; readers can
   * neither alter the session nor one another's view of it.
   */
  get state(): WritingState {
    this.snapshot ??= deepFreeze(structuredClone(this.current));
    return this.snapshot;
  }
  /** The save status alone, without copying the book. */
  get status(): SaveStatus {
    return this.current.status;
  }
  /** The committed revision and book, when nothing is waiting to save. */
  get committed(): SavedWritingBook | null {
    if (this.current.status !== "saved" || this.queue.length) return null;
    return {
      revision: this.revision,
      book: structuredClone(this.current.book),
    };
  }
  get goalProgress() {
    return goalSummary(this.current.book, this.ports.now());
  }
  /** Today's net words, unsaved changes included. */
  get wordsToday() {
    return todaysWords(this.current.book, this.ports.now());
  }
  get activeChapter() {
    const chapter =
      orderedChapters(this.current.book).find(
        (chapter) => chapter.id === this.selectedChapterId,
      ) ?? this.current.book.chapter;
    if (!chapter)
      throw new Error(
        "The manuscript has no chapters. Create or restore a chapter.",
      );
    return structuredClone(chapter);
  }
  get hasActiveChapter(): boolean {
    return orderedChapters(this.current.book).length > 0;
  }
  /** Queue one chapter command. Returns the new chapter's ID on create. */
  changeChapters(command: ChapterCommand): { createdId?: string } {
    if (this.current.access !== "editable" || this.current.conflict) return {};
    const before = new Set(orderedChapters(this.current.book).map((c) => c.id));
    const book = changeChapters(this.current.book, command, this.ports);
    this.enqueue(book, command.kind === "update" ? command.id : undefined);
    if (command.kind !== "create") return {};
    return {
      createdId: orderedChapters(book).find((c) => !before.has(c.id))?.id,
    };
  }
  /**
   * Queue one idea board command. Returns the created card or connection, if
   * any. Refused commands throw and leave the book unchanged; no-op commands
   * queue nothing. Board changes never add writing activity.
   */
  changeIdeaBoard(command: IdeaBoardCommand): { createdId?: string } {
    if (this.current.access !== "editable" || this.current.conflict)
      throw new Error(
        "Take editing control before changing the idea board. Your entered text is retained.",
      );
    const result = changeIdeaBoard(this.current.book, command, this.ports);
    if (result.changed) this.enqueue(result.book);
    return { createdId: result.createdId };
  }
  /**
   * Queue one mind-map command. Returns the created map or node, if any.
   * Refused commands throw and leave the book unchanged; no-op commands
   * queue nothing. Map changes never add writing activity.
   */
  changeMindMaps(command: MindMapAction): { createdId?: string } {
    if (this.current.access !== "editable" || this.current.conflict)
      throw new Error(
        "Take editing control before changing mind maps. Your entered text is retained.",
      );
    const result = changeMindMaps(this.current.book, command, this.ports);
    if (result.changed) this.enqueue(result.book);
    return { createdId: result.createdId };
  }
  /**
   * Queue one citation command. Refused commands throw and leave the book
   * unchanged; no-op edits queue nothing. Citations never add activity.
   */
  changeCitations(
    command: CitationCommand,
  ): Pick<BookCitationChange, "createdId" | "removed"> {
    if (this.current.access !== "editable" || this.current.conflict)
      throw new Error(
        "Take editing control before changing citations. Your entered details are retained.",
      );
    const result = changeCitations(this.current.book, command, this.ports);
    if (result.changed) this.enqueue(result.book);
    return { createdId: result.createdId, removed: result.removed };
  }
  /**
   * Queue one chapter's recovery from a restore point's book. The caller
   * pins the current saved state first; refused recoveries throw unchanged.
   */
  recoverChapter(source: WritingBook, chapterId: string): void {
    this.requireEditable("recovering a chapter");
    const book = recoverChapter(
      this.current.book,
      source,
      chapterId,
      this.ports,
    );
    this.selectedChapterId = chapterId;
    this.enqueue(book, chapterId);
  }
  /** Queue permanent removal of eligible trash; returns how many items. */
  purgeExpiredTrash(): number {
    this.requireEditable("removing trash permanently");
    const keys = expiredTrash(this.current.book, this.ports.now()).map(
      (item) => item.key,
    );
    if (keys.length) this.enqueue(purgeTrash(this.current.book, new Set(keys)));
    return keys.length;
  }
  private requireEditable(action: string): void {
    if (this.current.access !== "editable" || this.current.conflict)
      throw new Error(
        `Take editing control before ${action}. Nothing was changed.`,
      );
  }
  selectChapter(id: string): void {
    if (
      !orderedChapters(this.current.book).some((chapter) => chapter.id === id)
    )
      throw new Error("This chapter is no longer available.");
    this.selectedChapterId = id;
    this.publish(this.current);
  }
  updateCover(assetId: string | null): void {
    this.requireEditable("changing the cover");
    this.enqueue(withCover(this.current.book, assetId));
  }
  /** Relabel the book's markers; choosing the current style queues nothing. */
  updateMarkerStyle(style: MarkerStyle): void {
    this.requireEditable("changing the marker style");
    if (bookMarkerStyle(this.current.book) === style) return;
    this.enqueue(withMarkerStyle(this.current.book, style));
  }
  updateMetadata(title: string, author: string): void {
    if (this.current.access !== "editable" || this.current.conflict) return;
    const metadata = bookMetadataSchema.parse({ title, author });
    if (
      metadata.title === this.current.book.title &&
      metadata.author === this.current.book.author
    )
      return;
    this.enqueue({ ...this.current.book, ...metadata });
  }
  updateGoal(raw: unknown): void {
    if (this.current.access !== "editable" || this.current.conflict) return;
    const goal = writingGoalSchema.nullable().parse(raw);
    const book = this.current.book;
    const withoutBaseline = { ...book };
    delete withoutBaseline.goalBaseline;
    this.enqueue({
      ...withoutBaseline,
      goal,
      ...(goal
        ? {
            goalBaseline: {
              date: reportingDate(this.ports.now(), book.reportingTimeZone),
              words: manuscriptWords(book),
            },
          }
        : {}),
    });
  }
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  private publish(state: WritingState): void {
    const activeId = this.selectedChapterId ?? this.current.book.chapter?.id;
    this.selectedChapterId = orderedChapters(state.book).some(
      (chapter) => chapter.id === activeId,
    )
      ? activeId
      : state.book.chapter?.id;
    this.current = state;
    this.snapshot = undefined;
    this.listeners.forEach((listener) => listener());
  }
  edit(text: string): void {
    if (this.current.access !== "editable" || this.current.conflict) return;
    const chapter = this.activeChapter;
    if (text === chapterText(this.current.book, chapter.id)) return;
    const book = editWritingBook(
      this.current.book,
      text,
      this.ports,
      chapter.id,
    );
    this.enqueue(book, chapter.id);
  }
  /**
   * Queue a changed chapter document. `anchors` are the editor-mapped passage
   * attachments for the same change; they commit with the prose and activity.
   */
  editDocument(
    document: unknown,
    anchors?: readonly { id: string; anchor: unknown }[],
  ): void {
    if (this.current.access !== "editable" || this.current.conflict) return;
    const chapter = this.activeChapter;
    if (JSON.stringify(document) === JSON.stringify(chapter.document)) return;
    this.enqueue(
      editWritingDocument(
        this.current.book,
        document,
        this.ports,
        chapter.id,
        anchors,
      ),
      chapter.id,
    );
  }
  /** Passage attachments of the active chapter, for the editor to map. */
  get passageAnchors() {
    return this.hasActiveChapter
      ? trackedPassages(this.current.book.notes, this.activeChapter.id)
      : [];
  }
  updateWritingPreferences(raw: unknown): void {
    if (this.current.access !== "editable" || this.current.conflict) return;
    const writingPreferences = writingPreferencesSchema.parse(raw);
    if (
      JSON.stringify(writingPreferences) ===
      JSON.stringify(this.current.book.writingPreferences)
    )
      return;
    this.enqueue({ ...this.current.book, writingPreferences });
  }
  private enqueue(book: WritingBook, editedChapterId?: string): void {
    this.queue.push({ book, editedChapterId });
    this.publish({
      ...this.current,
      book,
      status:
        this.current.status === "failed"
          ? "failed"
          : this.running
            ? "saving"
            : "unsaved",
    });
  }
  private saveNotes(chapterId: string, notes: BookNote[]) {
    this.enqueue({ ...this.current.book, notes }, chapterId);
  }
  addNote(): string | undefined {
    if (this.current.access !== "editable" || this.current.conflict) return;
    const note = createChapterNote(this.ports.id(), this.activeChapter.id);
    if (this.current.book.notes.some((item) => item.id === note.id))
      throw new Error("Note identity already exists.");
    this.saveNotes(note.chapterId, [...this.current.book.notes, note]);
    return note.id;
  }
  addPassageNote(anchor: unknown): string | undefined {
    if (this.current.access !== "editable" || this.current.conflict) return;
    const chapter = this.activeChapter;
    const note = createPassageNote(
      this.ports.id(),
      chapter.id,
      chapter.document,
      anchor,
    );
    if (this.current.book.notes.some((item) => item.id === note.id))
      throw new Error("Note identity already exists.");
    this.saveNotes(note.chapterId, [...this.current.book.notes, note]);
    return note.id;
  }
  /**
   * Attach one note to new text; other notes and identities are unchanged.
   * Returns false when this tab cannot edit, so callers never report success.
   */
  reattachNote(id: string, anchor: unknown): boolean {
    if (this.current.access !== "editable" || this.current.conflict)
      return false;
    const chapter = this.activeChapter;
    const note = this.current.book.notes.find(
      (item) => item.id === id && item.chapterId === chapter.id,
    );
    if (!note) throw new Error("This note is no longer available.");
    const attached = reattachNote(note, chapter.document, anchor);
    this.saveNotes(
      chapter.id,
      this.current.book.notes.map((item) => (item.id === id ? attached : item)),
    );
    return true;
  }
  editNote(id: string, title: string, body: string): void {
    if (this.current.access !== "editable" || this.current.conflict) return;
    const note = this.current.book.notes.find((item) => item.id === id);
    if (!note) throw new Error("This note is no longer available.");
    if (note.title === title && note.body === body) return;
    this.saveNotes(
      note.chapterId,
      this.current.book.notes.map((item) =>
        item.id === id ? { ...item, title, body } : item,
      ),
    );
  }
  removeNote(id: string): void {
    if (this.current.access !== "editable" || this.current.conflict) return;
    const note = this.current.book.notes.find((item) => item.id === id);
    if (!note) throw new Error("This note is no longer available.");
    this.removedNotes.push(structuredClone(note));
    this.saveNotes(
      note.chapterId,
      this.current.book.notes.filter((item) => item.id !== id),
    );
  }
  get canUndoNoteRemoval(): boolean {
    if (!this.hasActiveChapter) return false;
    const note = this.removedNotes.at(-1);
    return (
      !!note &&
      note.chapterId === this.activeChapter.id &&
      !this.current.book.notes.some((item) => item.id === note.id)
    );
  }
  undoNoteRemoval(): string | undefined {
    if (
      this.current.access !== "editable" ||
      this.current.conflict ||
      !this.canUndoNoteRemoval
    )
      return;
    const removed = this.removedNotes.pop();
    if (!removed) return;
    // The passage may have changed since removal; never restore a stale range.
    const note = reconcileAnchor(removed, this.activeChapter.document);
    this.saveNotes(note.chapterId, [...this.current.book.notes, note]);
    return note.id;
  }
  flush(): Promise<void> {
    if (this.running) return this.running;
    if (this.current.access !== "editable" || this.current.conflict)
      return Promise.resolve();
    if (!this.queue.length) return Promise.resolve();
    this.publish({ ...this.current, status: "saving", error: undefined });
    this.running = this.drain().finally(() => {
      this.running = undefined;
    });
    return this.running;
  }
  private async drain(): Promise<void> {
    try {
      while (this.queue.length) {
        if (this.current.access !== "editable" || this.current.conflict) return;
        const next = this.queue[0];
        if (!next) break;
        const saved = await this.repository.save(
          this.revision,
          next.book,
          next.editedChapterId,
        );
        this.revision = saved.revision;
        this.queue.shift();
      }
      if (!this.current.conflict)
        this.publish({ ...this.current, status: "saved", error: undefined });
    } catch (error) {
      this.publish({
        ...this.current,
        status: "failed",
        book: this.current.book,
        ...(error instanceof WritingConflictError
          ? {
              access: "read-only" as const,
              conflict: structuredClone(error.committed),
            }
          : {}),
        error: saveFailureMessage(error),
      });
    }
  }
  observe(saved: SavedWritingBook, editable: boolean): void {
    if (openWritingBook(saved).kind !== "editable") {
      this.pause(
        "The committed book needs recovery. Your current draft is preserved.",
      );
      return;
    }
    if (
      this.current.status !== "saved" ||
      this.queue.length ||
      this.current.conflict
    ) {
      if (!editable)
        this.publish({
          ...this.current,
          access: "read-only",
          status: "failed",
          conflict: structuredClone(saved),
          error:
            "Editing control or the saved revision changed. Recover your draft before continuing.",
        });
      else if (!this.current.conflict && this.current.access !== "editable")
        this.publish({ ...this.current, access: "editable" });
      return;
    }
    this.revision = saved.revision;
    this.publish({
      status: "saved",
      book: structuredClone(saved.book),
      access: editable ? "editable" : "read-only",
    });
  }
  pause(error: string): void {
    this.publish({
      ...this.current,
      access: "read-only",
      error,
      status: this.current.status === "saved" ? "saved" : "failed",
    });
  }
  useCommittedAfterRecovery(): boolean {
    const committed = this.current.conflict;
    if (!committed || this.running) return false;
    this.recoveredDrafts.push(structuredClone(this.current.book));
    this.queue.length = 0;
    this.revision = committed.revision;
    this.publish({
      status: "saved",
      access: "read-only",
      book: structuredClone(committed.book),
    });
    return true;
  }
  /** What to call this tab's recovery copy when it is downloaded. */
  recoveryFileName(kind: "recovery" | "saved version" = "recovery"): string {
    return bookFileName(this.current.book, this.ports.now(), kind);
  }
  recoveryDownload(): string {
    return JSON.stringify(
      {
        format: "the-novel-way-recovery",
        formatVersion: 1,
        committedRevision: this.revision,
        book: this.current.book,
        committed: this.current.conflict,
        recoveredDrafts: this.recoveredDrafts,
        removedNotes: this.removedNotes,
      },
      null,
      2,
    );
  }
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const item of Object.values(value)) deepFreeze(item);
  }
  return value;
}
