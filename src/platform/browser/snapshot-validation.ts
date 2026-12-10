import { z } from "zod";
import {
  documentSchema,
  notesSchema,
  openEditor,
} from "../../features/manuscript";
import type { BookSnapshot } from "../../features/book";

const schema: z.ZodType<BookSnapshot> = z.strictObject({
  bookId: z.string().min(1),
  title: z.string(),
  document: documentSchema,
  notes: notesSchema,
  activity: z.array(
    z.strictObject({
      id: z.string().min(1),
      delta: z.number().int(),
      occurredAt: z.iso.datetime(),
    }),
  ),
  assets: z.array(
    z.strictObject({ id: z.string().min(1), bytes: z.instanceof(Blob) }),
  ),
});
export function validateSnapshot(raw: unknown): BookSnapshot {
  const snapshot = schema.parse(raw);
  for (const items of [snapshot.assets, snapshot.activity]) {
    if (new Set(items.map((item) => item.id)).size !== items.length)
      throw new Error("Duplicate record identity.");
  }
  const opened = openEditor(snapshot.document, snapshot.notes);
  if (opened.kind !== "editable") throw new Error(opened.reason);
  for (const block of snapshot.document.blocks) {
    if (
      block.kind === "picture" &&
      (!("assetId" in block) ||
        !snapshot.assets.some((asset) => asset.id === block.assetId))
    )
      throw new Error("A picture asset is missing.");
  }
  return snapshot;
}
