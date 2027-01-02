import { describe, expect, it } from "vitest";
import { smartCharacter } from "../../src/features/manuscript/smart-punctuation";

const OPEN_DOUBLE = "\u201C";
const CLOSE_DOUBLE = "\u201D";
const OPEN_SINGLE = "\u2018";
const CLOSE_SINGLE = "\u2019";
const EM_DASH = "\u2014";

describe("smart quotes", () => {
  it("opens a quote at the start of a paragraph", () => {
    expect(smartCharacter("", '"')).toEqual({ text: OPEN_DOUBLE, replaces: 0 });
    expect(smartCharacter("", "'")).toEqual({ text: OPEN_SINGLE, replaces: 0 });
  });

  it("opens a quote after a space, a bracket or a dash", () => {
    for (const before of ["She said ", "(", "[", "{", "tide\u2014", "1\u2013"])
      expect(smartCharacter(before, '"')?.text).toBe(OPEN_DOUBLE);
  });

  it("opens a quote inside another opening quote", () => {
    expect(smartCharacter(OPEN_DOUBLE, "'")?.text).toBe(OPEN_SINGLE);
    expect(smartCharacter(OPEN_SINGLE, '"')?.text).toBe(OPEN_DOUBLE);
  });

  it("closes a quote after a word or punctuation", () => {
    expect(smartCharacter("the tide", '"')?.text).toBe(CLOSE_DOUBLE);
    expect(smartCharacter("the tide.", '"')?.text).toBe(CLOSE_DOUBLE);
    expect(smartCharacter(`${OPEN_DOUBLE}No.${CLOSE_SINGLE}`, '"')?.text).toBe(
      CLOSE_DOUBLE,
    );
  });

  it("makes an apostrophe inside a word", () => {
    expect(smartCharacter("don", "'")).toEqual({
      text: CLOSE_SINGLE,
      replaces: 0,
    });
  });
});

describe("smart dashes", () => {
  it("makes an em dash from two hyphens", () => {
    expect(smartCharacter("tide-", "-")).toEqual({
      text: EM_DASH,
      replaces: 1,
    });
  });

  it("keeps a single hyphen", () => {
    expect(smartCharacter("sea", "-")).toBeUndefined();
    expect(smartCharacter("", "-")).toBeUndefined();
  });
});

describe("other characters", () => {
  it("are typed as they are", () => {
    for (const typed of ["a", " ", ".", "`", "\u201C"])
      expect(smartCharacter("the tide", typed)).toBeUndefined();
  });
});
