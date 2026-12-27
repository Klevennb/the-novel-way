import { describe, expect, test } from "vitest";
import type { Observation } from "../../experiments/beta-pilot/client/pilot-client";
import {
  DAILY_LIMITS,
  STORAGE_LIMITS,
} from "../../experiments/beta-pilot/model/free-tier";
import {
  projectDay,
  projectStorage,
  unitCost,
  UNITS,
  type Unit,
  type UnitCost,
} from "../../experiments/beta-pilot/model/projection";
import {
  ASSUMPTIONS,
  scenarios,
} from "../../experiments/beta-pilot/model/workload";

const usage = (overrides: Partial<NonNullable<Observation["usage"]>> = {}) => ({
  d1Queries: 1,
  d1RowsRead: 0,
  d1RowsWritten: 0,
  kvReads: 0,
  kvWrites: 0,
  kvDeletes: 0,
  kvBytesWritten: 0,
  ...overrides,
});
const observation = (
  ms: number,
  overrides: Partial<NonNullable<Observation["usage"]>>,
): Observation => ({
  operation: "test",
  status: 200,
  ms,
  requestBytes: 10,
  responseBytes: 100,
  usage: usage(overrides),
});
const zero = unitCost([]);
const costs = (overrides: Partial<Record<Unit, UnitCost>>) =>
  Object.fromEntries(
    UNITS.map((unit) => [unit, overrides[unit] ?? zero]),
  ) as Record<Unit, UnitCost>;

describe("pilot projection", () => {
  test("averages measured requests over the occurrences that made them", () => {
    const cost = unitCost(
      [
        observation(5, { d1RowsRead: 3, kvWrites: 1 }),
        observation(9, { d1RowsRead: 5 }),
        observation(7, {}),
      ],
      2,
    );
    expect(cost).toMatchObject({
      requests: 1.5,
      d1RowsRead: 4,
      kvWrites: 0.5,
      requestBytes: 15,
      msMax: 9,
      msMedian: 7,
    });
  });

  test("a platform response without usage still counts as a request", () => {
    const cost = unitCost([
      {
        operation: "x",
        status: 429,
        ms: 1,
        requestBytes: 0,
        responseBytes: 20,
      },
    ]);
    expect(cost.requests).toBe(1);
    expect(cost.d1RowsRead).toBe(0);
  });

  test("names the most constrained daily allowance and the headroom left", () => {
    const projection = projectDay(
      costs({
        readChapter: { ...zero, requests: 1, d1RowsRead: 4 },
        shareFirstVersion: {
          ...zero,
          requests: 80,
          kvWrites: 24,
          d1RowsWritten: 100,
        },
      }),
      { readChapter: 10_000, shareFirstVersion: 25 },
    );
    expect(projection.totals.workerRequests).toBe(12_000);
    expect(projection.totals.kvWrites).toBe(600);
    expect(projection.limiting).toBe("kvWrites");
    expect(projection.utilization.kvWrites).toBeCloseTo(
      600 / DAILY_LIMITS.kvWrites,
    );
    expect(projection.headroom).toBeCloseTo(DAILY_LIMITS.kvWrites / 600);
  });

  test("an idle day has unlimited headroom", () => {
    expect(projectDay(costs({}), {}).headroom).toBe(Infinity);
  });

  test("stored rounds are bounded by the tighter store", () => {
    const storage = projectStorage(
      { d1Bytes: 1_000_000, kvBytes: 20_000_000 },
      50,
    );
    expect(storage.kvBytes).toBe(1_000_000_000);
    expect(storage.kvAccountUse).toBe(1);
    expect(storage.d1DatabaseUse).toBe(
      50_000_000 / STORAGE_LIMITS.d1DatabaseBytes,
    );
    expect(storage.roundsThatFit).toBe(50);
  });

  test("scenarios model the planned 25 authors and about 500 readers", () => {
    const [busy, launch] = scenarios();
    const readers = ASSUMPTIONS.authors * ASSUMPTIONS.readersPerAuthor;
    expect(readers).toBe(500);
    expect(busy?.counts.readChapter).toBe(
      readers * ASSUMPTIONS.busyDay.chapters,
    );
    expect(launch?.counts.readChapter).toBe(readers * ASSUMPTIONS.chapters);
    expect(launch?.counts.shareFirstVersion).toBe(ASSUMPTIONS.authors);
  });
});
