import { documentSchema } from "./validation";
import { notesSchema } from "./notes";
import { EditorSession } from "./session";

export type { Block, ManuscriptDocument, TextRun } from "./document";
export type { Note, Position } from "./notes";
export type { EditorCommand } from "./commands";
export { documentSchema } from "./validation";
export { notesSchema } from "./notes";
export { countWords, WORD_COUNT_VERSION } from "./word-count";

export function openEditor(raw: unknown, rawNotes: unknown = []) {
  const parsed = documentSchema.safeParse(raw);
  if (!parsed.success)
    return {
      kind: "read-only" as const,
      raw,
      rawNotes,
      reason: parsed.error.message,
    };
  const notes = notesSchema.safeParse(rawNotes);
  if (!notes.success)
    return {
      kind: "read-only" as const,
      raw,
      rawNotes,
      reason: notes.error.message,
    };
  try {
    return {
      kind: "editable" as const,
      session: new EditorSession(parsed.data, notes.data),
    };
  } catch (error) {
    return {
      kind: "read-only" as const,
      raw,
      rawNotes,
      reason: error instanceof Error ? error.message : "Invalid editor input",
    };
  }
}
export { validatePaste, plainTextPaste } from "./paste";
