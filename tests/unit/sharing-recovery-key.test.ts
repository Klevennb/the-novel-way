import { describe, expect, test } from "vitest";
import {
  encodeRecoveryKey,
  readRecoveryKey,
  recoveryKeyFileName,
  RECOVERY_KEY_MAX_BYTES,
  type RecoveryKeyFields,
} from "../../src/features/beta-reading/recovery-key";

const fields: RecoveryKeyFields = {
  service: "https://sharing.example/",
  bookId: "0b6c6a9e-4f8f-4f4c-9b7e-5f2c1d3a4b5c",
  portableBookId: "portable-1",
  bookTitle: "The Harbour",
  createdAt: "2026-12-27T10:00:00.000Z",
  key: "A".repeat(43),
};

describe("book recovery key files", () => {
  test("a key round-trips through its readable file", () => {
    const text = encodeRecoveryKey(fields);
    expect(JSON.parse(text)).toMatchObject({
      format: "the-novel-way-book-recovery-key",
      formatVersion: 1,
    });
    expect(readRecoveryKey(text)).toEqual({
      kind: "key",
      key: {
        format: "the-novel-way-book-recovery-key",
        formatVersion: 1,
        ...fields,
      },
    });
  });

  test("other files, newer keys and damaged keys are told apart", () => {
    const file = JSON.parse(encodeRecoveryKey(fields)) as Record<
      string,
      unknown
    >;
    const text = (value: unknown) => JSON.stringify(value);
    expect(readRecoveryKey("not json")).toEqual({
      kind: "problem",
      problem: "not-a-key",
    });
    expect(
      readRecoveryKey(text({ format: "the-novel-way-backup" })),
    ).toMatchObject({
      problem: "not-a-key",
    });
    expect(readRecoveryKey(text({ ...file, formatVersion: 2 }))).toMatchObject({
      problem: "newer-key",
    });
    expect(readRecoveryKey(text({ ...file, key: "short" }))).toMatchObject({
      problem: "damaged-key",
    });
    expect(readRecoveryKey(text({ ...file, extra: true }))).toMatchObject({
      problem: "damaged-key",
    });
    expect(
      readRecoveryKey(" ".repeat(RECOVERY_KEY_MAX_BYTES + 1)),
    ).toMatchObject({ problem: "not-a-key" });
  });

  test("an invalid key is never written", () => {
    expect(() => encodeRecoveryKey({ ...fields, key: "too short" })).toThrow();
    expect(() =>
      encodeRecoveryKey({ ...fields, bookId: "not-a-uuid" }),
    ).toThrow();
  });

  test("file names are recognizable and safe", () => {
    expect(recoveryKeyFileName("The Harbour")).toBe(
      "The Harbour recovery key.novelway-key",
    );
    expect(recoveryKeyFileName('a/b:c*"d"\u0000')).toBe(
      "a b c d recovery key.novelway-key",
    );
    expect(recoveryKeyFileName("   ")).toBe(
      "Untitled book recovery key.novelway-key",
    );
    expect(recoveryKeyFileName("x".repeat(300))).toHaveLength(
      80 + " recovery key.novelway-key".length,
    );
  });
});
