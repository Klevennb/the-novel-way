/** Independent contracts: changing one does not imply changing the others. */
export const STORAGE_VERSIONS = {
  database: 7,
  book: 13,
  document: 1,
  wordCount: 1,
  backup: 6,
  transfer: 5,
  library: 1,
} as const;
