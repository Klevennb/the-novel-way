import type {
  BookBinding,
  SharingStore,
  StoredInstallation,
} from "../../src/features/beta-reading";

/** One browser's sharing storage, in memory: a fresh instance is a fresh browser. */
export class MemorySharingStore implements SharingStore {
  current: StoredInstallation | undefined;
  readonly bindings = new Map<string, BookBinding>();
  private key = (entryId: string, portableBookId: string) =>
    JSON.stringify([entryId, portableBookId]);

  async installation() {
    return this.current;
  }
  async saveInstallation(installation: StoredInstallation) {
    this.current = installation;
  }
  async clearInstallation() {
    this.current = undefined;
  }
  async binding(entryId: string, portableBookId: string) {
    return this.bindings.get(this.key(entryId, portableBookId));
  }
  async claimBinding(binding: BookBinding) {
    const key = this.key(binding.entryId, binding.portableBookId);
    if (this.bindings.has(key)) return false;
    this.bindings.set(key, binding);
    return true;
  }
  async saveBinding(binding: BookBinding) {
    this.bindings.set(
      this.key(binding.entryId, binding.portableBookId),
      binding,
    );
  }
  async releaseBinding(binding: BookBinding) {
    const key = this.key(binding.entryId, binding.portableBookId);
    if (this.bindings.get(key)?.bookId === binding.bookId)
      this.bindings.delete(key);
  }
}
