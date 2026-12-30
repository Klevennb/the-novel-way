import type { OwnerPresence } from "../../features/book";

/**
 * Each writing page holds a Web Lock named after its owner ID for its whole
 * life. The browser releases it when the page closes, crashes, reloads or
 * navigates away, which is exactly when the page's own release on
 * `pagehide` may never finish. Other pages read a free lock as "gone".
 */
const PREFIX = "the-novel-way:editing-page:";

const locks = (): LockManager | undefined =>
  typeof navigator !== "undefined" ? navigator.locks : undefined;

/**
 * Hold this page's presence lock until the page ends. Resolves once held,
 * so a page records itself as owner only while others can see it is here.
 * Without Web Locks it resolves at once and others never presume it gone.
 */
export function holdOwnerPresence(owner: string): Promise<void> {
  const manager = locks();
  if (!manager) return Promise.resolve();
  return new Promise((resolve, reject) => {
    manager
      .request(PREFIX + owner, () => {
        resolve();
        // Never settles: the lock lasts as long as the page.
        return new Promise<never>(() => {});
      })
      .catch(reject);
  });
}

const stopped = (error: unknown) =>
  error instanceof DOMException &&
  (error.name === "AbortError" || error.name === "TimeoutError");

/** Presence read from Web Locks; an unanswerable question means "present". */
export const browserOwnerPresence: OwnerPresence = {
  async isGone(owner, wait) {
    const manager = locks();
    if (!manager) return false;
    const name = PREFIX + owner;
    try {
      // Getting the lock proves its page is gone; it is let go at once.
      if (wait <= 0)
        return await manager.request(
          name,
          { ifAvailable: true },
          (lock) => lock !== null,
        );
      return await manager.request(
        name,
        { signal: AbortSignal.timeout(wait) },
        () => true,
      );
    } catch (error) {
      if (stopped(error)) return false;
      console.error(
        "Could not check whether the editing page is open",
        error instanceof Error ? error.name : "Unknown error",
      );
      return false;
    }
  },
};
