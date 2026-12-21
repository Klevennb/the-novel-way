import { orderedChapters, type WritingPorts } from "./writing-book";
import type {
  ControlledWritingRepository,
  WritingObservation,
} from "./writing-control";
import {
  BookInTrashError,
  BookMissingError,
  WritingConflictError,
} from "./writing-control";
import { WritingSession } from "./writing-session";
import { openWritingBook } from "./writing-validation";

export class EditingWorkspace {
  readonly session: WritingSession;
  private sequence = 0;
  private constructor(
    private readonly repository: ControlledWritingRepository,
    ports: WritingPorts,
    private observation: WritingObservation,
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
  static async open(
    repository: ControlledWritingRepository,
    ports: WritingPorts,
  ): Promise<EditingWorkspace> {
    let observation = await repository.inspect();
    let claimFailed = false;
    const opened = openWritingBook(observation.raw);
    if (opened.kind !== "editable")
      throw new Error("The stored book needs recovery.");
    if (observation.control.owner === null) {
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
    const workspace = new EditingWorkspace(repository, ports, observation);
    if (claimFailed)
      workspace.session.pause(
        "Could not claim editing control. Check browser storage and try taking control again.",
      );
    return workspace;
  }
  async refresh(): Promise<void> {
    const sequence = ++this.sequence;
    try {
      const observation = await this.repository.inspect();
      if (sequence === this.sequence) this.apply(observation);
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
