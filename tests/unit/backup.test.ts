import { expect, test } from "vitest";
import { createWritingBook } from "../../src/features/book";
import { encodeBackup, decodeBackup } from "../../src/features/recovery";

test("a full backup preserves canonical content, identities, activity and retained recovery", async () => {
  let id = 0;
  const saved = {
    revision: 0,
    book: createWritingBook("UTC", {
      id: () => `id-${++id}`,
      now: () => "2026-12-04T12:00:00.000Z",
    }),
  };
  saved.book.title = "Étoiles 星";
  const snapshot = {
    active: saved,
    recovery: [
      {
        id: "00000000-0000-4000-8000-000000000001",
        createdAt: "2026-12-04T12:00:00.000Z",
        saved,
      },
    ],
  };
  const pending = encodeBackup(snapshot);
  saved.book.title = "Mutated after export began";
  const decoded = await decodeBackup(await pending);
  expect(decoded.active.book.title).toBe("Étoiles 星");
  expect(decoded.active.book.chapter?.id).toBe("id-2");
  expect(decoded.recovery).toEqual([
    {
      id: "00000000-0000-4000-8000-000000000001",
      createdAt: "2026-12-04T12:00:00.000Z",
      saved: decoded.active,
    },
  ]);
});
