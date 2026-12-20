import { orderedChapters } from "../book";
import {
  decodeBackup,
  MAX_BACKUP_BYTES,
  type BackupSnapshot,
} from "../recovery";
import { shelfTitle, type ShelfItem } from "./shelf-search";

export interface ImportMatch {
  id: string;
  availability: "available" | "unavailable";
  title: string;
}

export function matchingNovels(
  items: ShelfItem[],
  bookId: string,
  matchingIds: Set<string>,
): ImportMatch[] {
  return items
    .filter(
      (item) =>
        item.summary?.bookId === bookId ||
        (!item.summary && matchingIds.has(item.id)),
    )
    .map((item) => ({
      id: item.id,
      availability: item.summary ? "available" : "unavailable",
      title: item.summary ? shelfTitle(item.summary) : "Unavailable novel",
    }));
}

export function importedTitle(title: string, titles: Set<string>) {
  const base = title.trim() || "Untitled novel";
  let candidate = base + " (imported copy)";
  for (let number = 2; titles.has(candidate); number++)
    candidate = base + " (imported copy " + number + ")";
  return candidate;
}

export interface ImportPorts {
  matches(bookId: string): Promise<ImportMatch[]>;
  add(snapshot: BackupSnapshot, copy: boolean): Promise<void>;
}

export async function previewNovel(file: File, ports: ImportPorts) {
  if (file.size > MAX_BACKUP_BYTES) throw new Error("Backup too large");
  const snapshot = await decodeBackup(new Uint8Array(await file.arrayBuffer()));
  const { book } = snapshot.active;
  const matches = await ports.matches(book.id);
  return {
    title: book.title || "Untitled novel",
    bookId: book.id,
    details: [
      `Chapters: ${orderedChapters(book).length} · Picture files: ${snapshot.assets?.length ?? 0} · Recovery copies: ${snapshot.recovery.length}`,
    ],
    matches,
    add: () => ports.add(snapshot, matches.length > 0),
  };
}
