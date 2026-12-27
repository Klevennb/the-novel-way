import type { Observation } from "../client/pilot-client";
import { DAILY_LIMITS, STORAGE_LIMITS, type DailyResource } from "./free-tier";

/** What one occurrence of a user-level action costs, as measured. */
export interface UnitCost {
  requests: number;
  d1RowsRead: number;
  d1RowsWritten: number;
  kvReads: number;
  kvWrites: number;
  kvDeletes: number;
  kvBytesWritten: number;
  requestBytes: number;
  responseBytes: number;
  /** Slowest and median wall time of its requests, as the client saw them. */
  msMax: number;
  msMedian: number;
}

export const UNITS = [
  "createRound",
  "inviteReader",
  "shareFirstVersion",
  "shareRevision",
  "shareQuestionnaire",
  "openRound",
  "readChapter",
  "readPicture",
  "submitFeedback",
  "authorSync",
  "archiveRound",
  "removeRound",
] as const;
export type Unit = (typeof UNITS)[number];

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
};

/** Cost per occurrence, from the requests made by `occurrences` of a unit. */
export function unitCost(
  observations: Observation[],
  occurrences = 1,
): UnitCost {
  const sum = (pick: (observation: Observation) => number) =>
    observations.reduce((total, observation) => total + pick(observation), 0) /
    occurrences;
  return {
    requests: observations.length / occurrences,
    d1RowsRead: sum((o) => o.usage?.d1RowsRead ?? 0),
    d1RowsWritten: sum((o) => o.usage?.d1RowsWritten ?? 0),
    kvReads: sum((o) => o.usage?.kvReads ?? 0),
    kvWrites: sum((o) => o.usage?.kvWrites ?? 0),
    kvDeletes: sum((o) => o.usage?.kvDeletes ?? 0),
    kvBytesWritten: sum((o) => o.usage?.kvBytesWritten ?? 0),
    requestBytes: sum((o) => o.requestBytes),
    responseBytes: sum((o) => o.responseBytes),
    msMax: Math.max(0, ...observations.map((o) => o.ms)),
    msMedian: median(observations.map((o) => o.ms)),
  };
}

export type Counts = Partial<Record<Unit, number>>;

export interface DailyProjection {
  totals: Record<DailyResource, number>;
  /** Share of each daily allowance used, where 1 means exhausted. */
  utilization: Record<DailyResource, number>;
  limiting: DailyResource;
  /** How many times this day's load would fit in the allowance. */
  headroom: number;
}

const RESOURCE_FIELDS: Record<DailyResource, keyof UnitCost> = {
  workerRequests: "requests",
  d1RowsRead: "d1RowsRead",
  d1RowsWritten: "d1RowsWritten",
  kvReads: "kvReads",
  kvWrites: "kvWrites",
  kvDeletes: "kvDeletes",
};

/** Multiply measured unit costs by a day's activity and compare with the limits. */
export function projectDay(
  costs: Record<Unit, UnitCost>,
  counts: Counts,
): DailyProjection {
  const resources = Object.keys(DAILY_LIMITS) as DailyResource[];
  const totals = Object.fromEntries(
    resources.map((resource) => [
      resource,
      Object.entries(counts).reduce(
        (total, [unit, count]) =>
          total + costs[unit as Unit][RESOURCE_FIELDS[resource]] * (count ?? 0),
        0,
      ),
    ]),
  ) as Record<DailyResource, number>;
  const utilization = Object.fromEntries(
    resources.map((resource) => [
      resource,
      totals[resource] / DAILY_LIMITS[resource],
    ]),
  ) as Record<DailyResource, number>;
  const limiting = resources.reduce((worst, resource) =>
    utilization[resource] > utilization[worst] ? resource : worst,
  );
  const peak = utilization[limiting];
  return {
    totals,
    utilization,
    limiting,
    headroom: peak ? 1 / peak : Infinity,
  };
}

export interface StorageProjection {
  d1Bytes: number;
  kvBytes: number;
  d1DatabaseUse: number;
  kvAccountUse: number;
  /** Stored rounds that would fit before the tighter store is full. */
  roundsThatFit: number;
}

/** Stored bytes when `rounds` rounds like the measured one are online at once. */
export function projectStorage(
  perRound: { d1Bytes: number; kvBytes: number },
  rounds: number,
): StorageProjection {
  const d1Bytes = perRound.d1Bytes * rounds;
  const kvBytes = perRound.kvBytes * rounds;
  return {
    d1Bytes,
    kvBytes,
    d1DatabaseUse: d1Bytes / STORAGE_LIMITS.d1DatabaseBytes,
    kvAccountUse: kvBytes / STORAGE_LIMITS.kvAccountBytes,
    roundsThatFit: Math.floor(
      Math.min(
        perRound.d1Bytes
          ? STORAGE_LIMITS.d1DatabaseBytes / perRound.d1Bytes
          : Infinity,
        perRound.kvBytes
          ? STORAGE_LIMITS.kvAccountBytes / perRound.kvBytes
          : Infinity,
      ),
    ),
  };
}
