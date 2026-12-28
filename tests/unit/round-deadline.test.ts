import { describe, expect, test } from "vitest";
import {
  deadlineText,
  fromLocalInput,
  roundAt,
  toLocalInput,
} from "../../src/features/beta-reading/round-deadline";
import {
  closingDescription,
  readDeadline,
} from "../../src/features/beta-reading/round-deadline-field";
import { deadlineSchema } from "../../src/features/beta-reading/sharing-contract";

const DEADLINE = "2030-03-02T12:00:00.000Z";
const open = {
  state: "open",
  closesAt: DEADLINE,
  closedAt: null,
  name: "Spring",
};

describe("a round's state at a moment", () => {
  test("an open round closes at its deadline and not a moment before", () => {
    expect(roundAt(open, "2030-03-02T11:59:59.999Z")).toBe(open);
    for (const now of [
      DEADLINE,
      "2030-03-02T12:00:00.001Z",
      "2031-01-01T00:00:00.000Z",
    ])
      expect(roundAt(open, now)).toEqual({
        ...open,
        state: "closed",
        closedAt: DEADLINE,
      });
  });

  test("rounds without a deadline, or not open, are as stored", () => {
    const later = "2040-01-01T00:00:00.000Z";
    const undated = { ...open, closesAt: null };
    expect(roundAt(undated, later)).toBe(undated);
    const closed = {
      ...open,
      state: "closed",
      closedAt: "2030-03-01T00:00:00.000Z",
    };
    expect(roundAt(closed, later)).toBe(closed);
    const uploading = { ...open, state: "uploading" };
    expect(roundAt(uploading, later)).toBe(uploading);
  });

  test("deadlines are normalized so they compare as text", () => {
    expect(deadlineSchema.parse("2030-03-02T12:00:00Z")).toBe(DEADLINE);
    expect(deadlineSchema.safeParse("2030-03-02T12:00:00+01:00").success).toBe(
      false,
    );
    expect(deadlineSchema.safeParse("next Tuesday").success).toBe(false);
  });
});

describe("showing and entering deadlines", () => {
  test("the same deadline reads correctly in different time zones", () => {
    expect(deadlineText(DEADLINE, "America/Chicago")).toBe(
      "Saturday, March 2, 2030 at 6:00 AM CST",
    );
    expect(deadlineText(DEADLINE, "Asia/Tokyo")).toBe(
      "Saturday, March 2, 2030 at 9:00 PM GMT+9",
    );
    expect(deadlineText(DEADLINE, "UTC")).toBe(
      "Saturday, March 2, 2030 at 12:00 PM UTC",
    );
  });

  test("a local date and time is read in this browser's time zone", () => {
    const value = "2030-03-02T17:30";
    const iso = fromLocalInput(value);
    expect(iso).toBe(new Date(2030, 2, 2, 17, 30).toISOString());
    expect(toLocalInput(iso ?? "")).toBe(value);
    for (const invalid of [
      "",
      "2030-02-30T10:00",
      "2030-03-02",
      "2030-03-02T25:00x",
    ])
      expect(fromLocalInput(invalid)).toBeUndefined();
  });

  test("a deadline must be complete and in the future; empty means none", () => {
    const now = new Date(2030, 2, 2, 12, 0);
    expect(readDeadline("", now)).toEqual({ ok: true, closesAt: null });
    expect(readDeadline("2030-03-02T12:01", now)).toEqual({
      ok: true,
      closesAt: new Date(2030, 2, 2, 12, 1).toISOString(),
    });
    expect(readDeadline("2030-03-02T12:00", now)).toEqual({
      ok: false,
      problem: "Choose a closing date in the future.",
    });
    expect(readDeadline("2030-03-0", now)).toMatchObject({ ok: false });
  });

  test("every description says that closing by hand also ends access", () => {
    expect(closingDescription(null)).toMatch(
      /No closing date\..*Closing the round yourself also ends all reader access/,
    );
    expect(closingDescription(DEADLINE)).toMatch(
      /Readers lose all access then, including withdrawing feedback/,
    );
  });
});
