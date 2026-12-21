import { allChapters, orderedChapters } from "../book";
import {
  decodeBackup,
  coverDetails,
  decodeTransfer,
  MAX_TRANSFER_BYTES,
  describeOmissions,
  summarizeTransfer,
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

async function readNovel(
  file: File,
): Promise<{ snapshot: BackupSnapshot; details: string[] }> {
  if (file.name.toLowerCase().endsWith(".json")) {
    if (file.size > MAX_TRANSFER_BYTES) throw new Error("Transfer too large");
    const transfer = decodeTransfer(new Uint8Array(await file.arrayBuffer()));
    const { active, recovery, reading, print } = transfer;
    const summary = summarizeTransfer(transfer);
    const details = [
      `JSON transfer · Picture files omitted: ${summary.omittedPictures}. Reattach files in the Pictures panel. Captions and notes are preserved.`,
      ...describeOmissions(summary),
    ];
    for (const chapter of allChapters(active.book)) {
      for (const block of chapter.document.blocks) {
        if (block.kind === "picture" && "omitted" in block) {
          details.push(
            [block.omitted.name, block.alt, block.caption]
              .filter(Boolean)
              .join(" — "),
          );
        }
      }
    }
    return {
      snapshot: {
        active,
        recovery,
        ...(reading ? { reading } : {}),
        ...(print ? { print } : {}),
      },
      details,
    };
  }
  if (file.size > MAX_BACKUP_BYTES) throw new Error("Backup too large");
  const snapshot = await decodeBackup(new Uint8Array(await file.arrayBuffer()));
  return {
    snapshot,
    details: [
      `Full backup · Picture files: ${snapshot.assets?.length ?? 0}`,
      ...coverDetails(snapshot),
    ],
  };
}

export async function previewNovel(file: File, ports: ImportPorts) {
  const { snapshot, details } = await readNovel(file);
  const { book } = snapshot.active;
  const matches = await ports.matches(book.id);
  return {
    title: book.title || "Untitled novel",
    bookId: book.id,
    details: [
      `Chapters: ${orderedChapters(book).length} · Recovery copies: ${snapshot.recovery.length}`,
      ...details,
    ],
    matches,
    add: () => ports.add(snapshot, matches.length > 0),
  };
}
