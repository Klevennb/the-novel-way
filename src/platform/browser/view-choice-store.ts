import type { ViewChoiceStore } from "../../features/book";

const KEY = "the-novel-way:writing-view";

/** Firefox throws XPCOM exceptions, not Errors, from a closing page. */
const errorName = (error: unknown) =>
  typeof error === "object" &&
  error !== null &&
  "name" in error &&
  typeof error.name === "string"
    ? error.name
    : "Unknown error";

/**
 * Focus mode and the goal line are remembered in local storage, for every
 * book on this device. A failure only means the choice is not remembered.
 */
export const browserViewChoices: ViewChoiceStore = {
  load() {
    try {
      const raw = localStorage.getItem(KEY);
      return raw === null ? undefined : (JSON.parse(raw) as unknown);
    } catch (error) {
      console.warn("Could not read your writing view", errorName(error));
      return undefined;
    }
  },
  save(choices) {
    try {
      localStorage.setItem(KEY, JSON.stringify(choices));
    } catch (error) {
      console.warn("Could not remember your writing view", errorName(error));
    }
  },
};
