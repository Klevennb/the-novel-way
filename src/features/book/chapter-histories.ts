/** Inactive editor sessions, oldest first. Taking one makes room for the chapter being left. */
export class ChapterHistories<T> {
  private readonly inactive = new Map<
    string,
    { document: string; editor: T }
  >();

  remember(identity: string, document: string, editor: T) {
    this.inactive.delete(identity);
    this.inactive.set(identity, { document, editor });
    const oldest = this.inactive.keys().next();
    if (this.inactive.size > 10 && !oldest.done)
      this.inactive.delete(oldest.value);
  }

  take(identity: string, document: string): T | undefined {
    const kept = this.inactive.get(identity);
    this.inactive.delete(identity);
    return kept?.document === document ? kept.editor : undefined;
  }

  clear() {
    this.inactive.clear();
  }
}
