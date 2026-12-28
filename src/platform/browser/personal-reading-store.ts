import type { ReadingStore } from "../../features/reader";

/** No invitation, names or chapter content. Only local preferences and place. */
export const personalReadingStore: ReadingStore = {
  async load(key) {
    try {
      const text = localStorage.getItem(key);
      return text === null ? undefined : (JSON.parse(text) as unknown);
    } catch {
      // ReadingSession treats unreadable state as a recoverable problem.
      return "unreadable";
    }
  },
  async save(key, state) {
    localStorage.setItem(key, JSON.stringify(state));
  },
};
