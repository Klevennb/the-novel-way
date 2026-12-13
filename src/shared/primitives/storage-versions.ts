/** Independent contracts: changing one does not imply changing the others. */
export const STORAGE_VERSIONS = {
  database: 7,
  book: 12,
  document: 1,
  wordCount: 1,
  backup: 5,
  transfer: 4,
  library: 1,
} as const;
