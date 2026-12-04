import {
  chapterText,
  editWritingBook,
  type SavedWritingBook,
  type WritingBook,
  type WritingPorts,
  type WritingRepository,
} from "./writing-book";
import { openWritingBook } from "./writing-validation";

export type SaveStatus = "saved" | "unsaved" | "saving" | "failed";
export interface WritingState {
  status: SaveStatus;
  book: WritingBook;
  error?: string;
}

export class WritingSession {
  private current: WritingState;
  private revision: number;
  private readonly queue: WritingBook[] = [];
  private running?: Promise<void>;
  private readonly listeners = new Set<() => void>();

  constructor(
    saved: SavedWritingBook,
    private readonly repository: WritingRepository,
    private readonly ports: WritingPorts,
  ) {
    if (openWritingBook(saved).kind !== "editable")
      throw new Error(
        "This book cannot be edited safely. Preserve a recovery copy before continuing.",
      );
    this.revision = saved.revision;
    this.current = { status: "saved", book: structuredClone(saved.book) };
  }
  get state(): WritingState {
    return structuredClone(this.current);
  }
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  private publish(state: WritingState): void {
    this.current = state;
    this.listeners.forEach((listener) => listener());
  }
  edit(text: string): void {
    if (text === chapterText(this.current.book)) return;
    const book = editWritingBook(this.current.book, text, this.ports);
    this.queue.push(book);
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
  flush(): Promise<void> {
    if (this.running) return this.running;
    if (!this.queue.length) return Promise.resolve();
    this.publish({ status: "saving", book: this.current.book });
    this.running = this.drain().finally(() => {
      this.running = undefined;
    });
    return this.running;
  }
  private async drain(): Promise<void> {
    try {
      while (this.queue.length) {
        const next = this.queue[0];
        if (!next) break;
        const saved = await this.repository.save(this.revision, next);
        this.revision = saved.revision;
        this.queue.shift();
      }
      this.publish({ status: "saved", book: this.current.book });
    } catch (error) {
      this.publish({
        status: "failed",
        book: this.current.book,
        error:
          error instanceof Error ? error.message : "Storage is unavailable.",
      });
    }
  }
  recoveryDownload(): string {
    return JSON.stringify(
      {
        format: "the-novel-way-recovery",
        formatVersion: 1,
        committedRevision: this.revision,
        book: this.current.book,
      },
      null,
      2,
    );
  }
}
