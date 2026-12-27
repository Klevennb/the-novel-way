import { describe, expect, test } from "vitest";
import {
  ALPHABET,
  codeHash,
  displayCode,
  insertSql,
  newCode,
  parseArguments,
} from "../../service/cli/activation-codes.mjs";
import { readActivationCode } from "../../src/features/beta-reading/activation-code";

describe("issuing codes", () => {
  test("a code is 20 Crockford characters that the app reads back unchanged", () => {
    for (let index = 0; index < 200; index++) {
      const code = newCode();
      expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{20}$/);
      expect(readActivationCode(displayCode(code))).toEqual({
        kind: "code",
        code,
      });
    }
  });

  test("every byte maps to a character, so characters are equally likely", () => {
    const bytes = Uint8Array.from({ length: 20 }, (_, index) => index * 13);
    const code = newCode(() => bytes);
    expect([...code]).toEqual([...bytes].map((byte) => ALPHABET[byte % 32]));
    expect(256 % ALPHABET.length).toBe(0);
  });

  test("the command hashes a code exactly as the service does", async () => {
    const code = newCode();
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(code),
    );
    const hex = [...new Uint8Array(digest)]
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
    expect(codeHash(code)).toBe(hex);
  });

  test("the SQL holds hashes, never codes, and refuses values that could escape it", () => {
    const codes = [newCode(), newCode()];
    const sql = insertSql(codes, "pilot author", "2026-12-27T10:00:00.000Z");
    for (const code of codes) {
      expect(sql).not.toContain(code);
      expect(sql).toContain(codeHash(code));
    }
    expect(() => insertSql(codes, "it's", "2026-12-27T10:00:00.000Z")).toThrow(
      /label/,
    );
    expect(() => insertSql(codes, "ok", "2026'); DROP")).toThrow(/time/);
  });

  test("the command needs a target and bounds the count", () => {
    expect(parseArguments(["--local", "--count", "3"])).toMatchObject({
      target: "local",
      count: 3,
    });
    expect(() => parseArguments([])).toThrow(/--local or --remote/);
    expect(() => parseArguments(["--remote", "--count", "51"])).toThrow(
      /count/,
    );
    expect(() => parseArguments(["--remote", "--persist-to", "x"])).toThrow(
      /only with --local/,
    );
    expect(() => parseArguments(["--local", "--force"])).toThrow(/Unknown/);
  });
});

describe("typing a code", () => {
  test("case, spaces, dashes and look-alike letters are forgiven", () => {
    expect(readActivationCode(" abcde-fghjk mnpqr-stvwx ")).toEqual({
      kind: "code",
      code: "ABCDEFGHJKMNPQRSTVWX",
    });
    expect(readActivationCode("OOOOO-IIIII-LLLLL-00000")).toEqual({
      kind: "code",
      code: "00000111111111100000",
    });
  });

  test("empty and malformed entries are named, not sent", () => {
    expect(readActivationCode(" - ")).toEqual({
      kind: "problem",
      problem: "empty",
    });
    expect(readActivationCode("ABCDE-FGHJK")).toEqual({
      kind: "problem",
      problem: "malformed",
    });
    expect(readActivationCode("UUUUU-UUUUU-UUUUU-UUUUU")).toEqual({
      kind: "problem",
      problem: "malformed",
    });
  });
});
