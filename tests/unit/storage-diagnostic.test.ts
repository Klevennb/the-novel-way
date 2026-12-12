import { expect, test } from "vitest";
import {
  serializeStorageDiagnostic,
  type StorageDiagnostic,
} from "../../src/platform/browser/storage-diagnostic";

test("future diagnostic values preserve binary files, maps, sets and special scalar values", async () => {
  const diagnostic: StorageDiagnostic = {
    format: "the-novel-way-storage-diagnostic",
    version: 1,
    databaseVersion: 999,
    stores: [
      {
        name: "future",
        keyPath: null,
        autoIncrement: false,
        keys: ["book"],
        values: [
          {
            prose: new Map([["chapter", "Future manuscript"]]),
            tags: new Set(["kept"]),
            picture: new Blob([new Uint8Array([4, 8, 15])], {
              type: "image/png",
            }),
            edited: new Date("2026-12-11T12:00:00.000Z"),
            count: 123n,
            unset: undefined,
          },
        ],
      },
    ],
  };
  const parsed = JSON.parse(await serializeStorageDiagnostic(diagnostic));
  expect(parsed.stores[0].values[0]).toEqual({
    prose: { type: "Map", entries: [["chapter", "Future manuscript"]] },
    tags: { type: "Set", values: ["kept"] },
    picture: { type: "Blob", mimeType: "image/png", bytes: [4, 8, 15] },
    edited: { type: "Date", value: "2026-12-11T12:00:00.000Z" },
    count: { type: "BigInt", value: "123" },
    unset: { type: "Undefined" },
  });
});

test("diagnostics preserve native values or explicitly fail instead of omitting them", async () => {
  const diagnostic: StorageDiagnostic = {
    format: "the-novel-way-storage-diagnostic",
    version: 1,
    databaseVersion: 999,
    stores: [
      {
        name: "future",
        keyPath: null,
        autoIncrement: false,
        keys: [],
        values: [
          new Uint8Array([2, 3]),
          /chapter/gi,
          Number.NaN,
          new File([new Uint8Array([9])], "picture.png", {
            type: "image/png",
            lastModified: 123,
          }),
        ],
      },
    ],
  };
  const parsed = JSON.parse(await serializeStorageDiagnostic(diagnostic));
  expect(parsed.stores[0].values).toEqual([
    { type: "Uint8Array", bytes: [2, 3] },
    { type: "RegExp", source: "chapter", flags: "gi" },
    { type: "Number", value: "NaN" },
    {
      type: "File",
      mimeType: "image/png",
      name: "picture.png",
      lastModified: 123,
      bytes: [9],
    },
  ]);
  const values = diagnostic.stores[0]?.values;
  if (!values) throw new Error("Missing fixture");
  values.push(values);
  await expect(serializeStorageDiagnostic(diagnostic)).rejects.toThrow(
    "cyclic",
  );
  values.pop();
  values.push(new Error("Native type requiring a compatible app"));
  await expect(serializeStorageDiagnostic(diagnostic)).rejects.toThrow(
    "compatible application",
  );
});
