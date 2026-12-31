import { orderedChapters, type WritingPorts } from "./writing-book";
import type {
  BookTabs,
  ControlledWritingRepository,
  OwnerPresence,
  WritingObservation,
} from "./writing-control";
import {
  BookInTrashError,
  BookMissingError,
  WritingConflictError,
  unknownPresence,
  unknownTabs,
} from "./writing-control";

/**
 * How long opening a book waits for a recorded owner's page to finish
 * closing. A reload or a navigation can start this page a moment before the
 * browser lets go of the page it replaces.
 */
export const OPEN_PRESENCE_WAIT_MS = 1_000;
import { WritingSession } from "./writing-session";
import { openWritingBook } from "./writing-validation";

export class EditingWorkspace {
  readonly session: WritingSession;
  private sequence = 0;
  private others = true;
  private readonly tabWatchers = new Set<() => void>();
  private constructor(
    private readonly repository: ControlledWritingRepository,
    ports: WritingPorts,
    private observation: WritingObservation,
    private readonly presence: OwnerPresence,
    private readonly tabs: BookTabs,
  ) {
    const opened = openWritingBook(observation.raw);
    if (opened.kind !== "editable")
      throw new Error("The stored book needs recovery.");
    this.session = new WritingSession(
      opened.saved,
      repository,
      ports,
      observation.control.owner === repository.ownerId,
    );
    const id = observation.lastEditedChapterId;
    if (
      id &&
      orderedChapters(opened.saved.book).some((chapter) => chapter.id === id)
    )
      this.session.selectChapter(id);
  }
  /**
   * Open the book, claiming editing control when no page holds it: when
   * none is recorded, or the recorded page is gone. The claim is fenced, so
   * a page that is still editing is never overridden.
   */
  static async open(
    repository: ControlledWritingRepository,
    ports: WritingPorts,
    presence: OwnerPresence = unknownPresence,
    tabs: BookTabs = unknownTabs,
  ): Promise<EditingWorkspace> {
    let observation = await repository.inspect();
    let claimFailed = false;
    const opened = openWritingBook(observation.raw);
    if (opened.kind !== "editable")
      throw new Error("The stored book needs recovery.");
    const owner = observation.control.owner;
    if (
      owner === null ||
      (owner !== repository.ownerId &&
        (await presence.isGone(owner, OPEN_PRESENCE_WAIT_MS)))
    ) {
      try {
        observation = await repository.claim({
          revision: opened.saved.revision,
          control: observation.control,
        });
      } catch (error) {
        claimFailed = !(error instanceof WritingConflictError);
        observation = await repository.inspect();
      }
    }
    const workspace = new EditingWorkspace(
      repository,
      ports,
      observation,
      presence,
      tabs,
    );
    await workspace.checkTabs();
    if (claimFailed)
      workspace.session.pause(
        "Could not claim editing control. Check browser storage and try taking control again.",
      );
    return workspace;
  }
  /** Whether another page has this book open; true when unknown. */
  get otherTabsOpen(): boolean {
    return this.others;
  }
  /** Call `watcher` whenever `otherTabsOpen` changes. */
  watchTabs(watcher: () => void): () => void {
    this.tabWatchers.add(watcher);
    return () => this.tabWatchers.delete(watcher);
  }
  /** A check that fails counts as unknown, so the choice stays available. */
  private async checkTabs(): Promise<void> {
    let others = true;
    try {
      others = await this.tabs.othersOpen();
    } catch (error) {
      console.error(
        "Could not check for other tabs of this book",
        error instanceof Error ? error.name : "Unknown error",
      );
    }
    if (others === this.others) return;
    this.others = others;
    for (const watcher of this.tabWatchers) watcher();
  }
  async refresh(): Promise<void> {
    void this.checkTabs();
    const sequence = ++this.sequence;
    try {
      let observation = await this.repository.inspect();
      if (sequence !== this.sequence) return;
      if (await this.canAdopt(observation)) {
        observation = await this.adopt(observation);
        if (sequence !== this.sequence) return;
      }
      this.apply(observation);
    } catch (error) {
      if (sequence === this.sequence)
        this.session.pause(
          error instanceof BookInTrashError
            ? "This novel was moved to Trash in another tab. Your draft is preserved; download it, or restore the novel from Trash and reopen it."
            : error instanceof BookMissingError
              ? "This novel was removed permanently in another tab. Nothing will be saved to it or to another novel. Download your draft to keep it."
              : "Could not check editing control. Your draft is preserved. Retry checking before continuing.",
        );
    }
  }
  /**
   * A read-only page with nothing to lose takes over when the owning page
   * closed, crashed or navigated away without handing control back. Control
   * that was handed back stays free, so the book can be moved to Trash; a
   * reader takes it with Take editing control.
   */
  private async canAdopt(observation: WritingObservation): Promise<boolean> {
    const { owner } = observation.control;
    const { status, conflict, access } = this.session.state;
    if (access === "editable") return false;
    if (status !== "saved" || conflict) return false;
    if (owner === null || owner === this.repository.ownerId) return false;
    return this.presence.isGone(owner, 0);
  }
  private async adopt(
    observation: WritingObservation,
  ): Promise<WritingObservation> {
    const opened = openWritingBook(observation.raw);
    if (opened.kind !== "editable") return observation;
    try {
      return await this.repository.claim({
        revision: opened.saved.revision,
        control: observation.control,
      });
    } catch (error) {
      // Another page claimed first; it is editing, so stay read-only.
      if (error instanceof WritingConflictError)
        return this.repository.inspect();
      throw error;
    }
  }
  private apply(observation: WritingObservation): void {
    this.observation = observation;
    const opened = openWritingBook(observation.raw);
    if (opened.kind !== "editable") {
      this.session.pause(
        "The saved content needs recovery. Download the saved version and your draft before reopening.",
      );
      return;
    }
    this.session.observe(
      opened.saved,
      observation.control.owner === this.repository.ownerId,
    );
  }
  async takeControl(): Promise<void> {
    if (this.session.state.status !== "saved" || this.session.state.conflict)
      return;
    const opened = openWritingBook(this.observation.raw);
    if (opened.kind !== "editable") return;
    ++this.sequence;
    try {
      const observation = await this.repository.claim({
        revision: opened.saved.revision,
        control: this.observation.control,
      });
      ++this.sequence;
      this.apply(observation);
    } catch (error) {
      await this.refresh();
      this.session.pause(
        error instanceof WritingConflictError
          ? "The owner or revision changed before takeover. Check the saved version and try taking control again."
          : "Could not take editing control. Check browser storage and retry; your draft is preserved.",
      );
    }
  }
  async release(): Promise<void> {
    if (this.session.state.status !== "saved") return;
    try {
      await this.repository.release();
      await this.refresh();
    } catch {
      this.session.pause(
        "Could not release editing control. Check storage and retry.",
      );
    }
  }
  savedRecoveryDownload(): string {
    const opened = openWritingBook(this.observation.raw);
    const conflict = this.session.state.conflict;
    return JSON.stringify(
      opened.kind === "editable" &&
        conflict &&
        conflict.revision >= opened.saved.revision
        ? conflict
        : this.observation.raw,
      null,
      2,
    );
  }
}
