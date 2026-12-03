import type { BookSnapshot } from "../../src/features/book";
import { manuscriptFixture, noteFixture } from "./manuscript";

export function storageFixture(): BookSnapshot {
  return {
    bookId: "fixture-book",
    title: "Original book",
    document: structuredClone(manuscriptFixture),
    notes: structuredClone(noteFixture),
    activity: [],
    assets: [
      {
        id: "harbour",
        bytes: new Blob(["original picture bytes"], { type: "image/png" }),
      },
    ],
  };
}
