import type { ManuscriptDocument, Note } from "../manuscript";

export interface Activity {
  id: string;
  delta: number;
  occurredAt: string;
}
export interface StoredAsset {
  id: string;
  bytes: Blob;
}
export interface BookSnapshot {
  bookId: string;
  title: string;
  document: ManuscriptDocument;
  notes: Note[];
  activity: Activity[];
  assets: StoredAsset[];
}
export interface Head {
  datasetId: string;
  revision: number;
}
export interface SavedBook extends Head {
  snapshot: BookSnapshot;
}
export interface BookRepository {
  create(snapshot: BookSnapshot): Promise<Head>;
  read(): Promise<SavedBook>;
  save(expected: Head, snapshot: BookSnapshot): Promise<Head>;
  stageRestore(snapshot: BookSnapshot, expected: Head): Promise<string>;
  activateRestore(stagedId: string): Promise<Head>;
  readDataset(id: string): Promise<SavedBook>;
  recoveryCandidates(): Promise<SavedBook[]>;
  close(): void;
  destroy(): Promise<void>;
}
