import { z } from "zod";

/**
 * How the author likes to see the writing page on this device: in focus
 * mode, and with the goal line above the text. Like the writing place, it
 * is browser UI state; it is never part of a book or its backups.
 */
export interface ViewChoices {
  focus: boolean;
  goalLine: boolean;
}
export const defaultViewChoices: ViewChoices = {
  focus: false,
  goalLine: false,
};

const choicesSchema = z.object({
  focus: z.boolean().catch(false),
  goalLine: z.boolean().catch(false),
});

/** Stored choices; anything missing or not understood falls back to off. */
export function parseViewChoices(raw: unknown): ViewChoices {
  const parsed = choicesSchema.safeParse(raw);
  return parsed.success ? parsed.data : { ...defaultViewChoices };
}

/** Per-device storage for the view choices. */
export interface ViewChoiceStore {
  load(): unknown;
  save(choices: ViewChoices): void;
}
/** For hosts without such storage: nothing is remembered. */
export const forgetfulChoices: ViewChoiceStore = {
  load: () => undefined,
  save: () => {},
};

/** The current choices, saved on every change and shared by the views. */
export function createViewChoices(store: ViewChoiceStore) {
  let current = parseViewChoices(store.load());
  const listeners = new Set<() => void>();
  return {
    get: (): ViewChoices => current,
    set(change: Partial<ViewChoices>) {
      const next = { ...current, ...change };
      if (next.focus === current.focus && next.goalLine === current.goalLine)
        return;
      current = next;
      store.save(current);
      listeners.forEach((listener) => listener());
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
export type ViewChoicesState = ReturnType<typeof createViewChoices>;
