export type StorageDurabilityState =
  "unsupported" | "best-effort" | "persistent";

export interface StorageDurability {
  status(): Promise<StorageDurabilityState>;
  request(): Promise<StorageDurabilityState>;
}

export function durabilityMessage(state: StorageDurabilityState): string {
  switch (state) {
    case "persistent":
      return "Persistent storage is granted. The browser should protect this site's data from automatic eviction.";
    case "best-effort":
      return "Storage is best effort. The browser may remove this site's data when space is low. You can request persistent storage.";
    case "unsupported":
      return "This browser does not support requesting persistent storage.";
  }
}
