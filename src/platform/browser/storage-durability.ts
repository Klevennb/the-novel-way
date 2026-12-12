import type {
  StorageDurability,
  StorageDurabilityState,
} from "../../features/recovery";

type Persistence = Partial<Pick<StorageManager, "persisted" | "persist">>;

/** Permission is requested only from an explicit author action. */
export class BrowserStorageDurability implements StorageDurability {
  constructor(private readonly storage: Persistence | undefined) {}

  async status(): Promise<StorageDurabilityState> {
    if (!this.storage?.persisted || !this.storage.persist) return "unsupported";
    return (await this.storage.persisted()) ? "persistent" : "best-effort";
  }

  async request(): Promise<StorageDurabilityState> {
    if (!this.storage?.persisted || !this.storage.persist) return "unsupported";
    if (await this.storage.persisted()) return "persistent";
    return (await this.storage.persist()) ? "persistent" : "best-effort";
  }
}
