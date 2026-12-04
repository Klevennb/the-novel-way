// Public editor-independent content contract for domain consumers.
export type { Block, ManuscriptDocument, TextRun } from "./document";
export { documentSchema } from "./validation";
export { countWords, WORD_COUNT_VERSION } from "./word-count";
