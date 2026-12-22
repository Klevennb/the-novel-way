/** Independent contracts: changing one does not imply changing the others. */
export const STORAGE_VERSIONS = {
  database: 7,
  book: 15,
  document: 3,
  wordCount: 1,
  backup: 6,
  transfer: 5,
  library: 2,
} as const;
