/** Independent contracts: changing one does not imply changing the others. */
export const STORAGE_VERSIONS = {
  database: 6,
  book: 12,
  document: 1,
  wordCount: 1,
  backup: 5,
  transfer: 4,
} as const;
