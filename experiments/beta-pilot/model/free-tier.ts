/**
 * Cloudflare Free plan allowances the pilot depends on, as published on the
 * first-party pages below, read on December 26, 2026. Daily allowances reset at
 * 00:00 UTC. Recheck these pages before relying on the figures.
 */
export const FREE_TIER_SOURCES = {
  readOn: "2026-12-26",
  pages: {
    "Workers limits (updated 2026-12-22)":
      "https://developers.cloudflare.com/workers/platform/limits/",
    "Workers pricing (updated 2026-12-21)":
      "https://developers.cloudflare.com/workers/platform/pricing/",
    "D1 limits (updated 2026-12-23)":
      "https://developers.cloudflare.com/d1/platform/limits/",
    "D1 pricing (updated 2026-10-30)":
      "https://developers.cloudflare.com/d1/platform/pricing/",
    "KV limits (updated 2026-10-30)":
      "https://developers.cloudflare.com/kv/platform/limits/",
    "Pages limits (updated 2026-11-28)":
      "https://developers.cloudflare.com/pages/platform/limits/",
    "Static assets billing (updated 2026-11-12)":
      "https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/",
    "R2 pricing (updated 2026-12-15)":
      "https://developers.cloudflare.com/r2/pricing/",
  },
} as const;

/** Allowances that reset daily. */
export const DAILY_LIMITS = {
  workerRequests: 100_000,
  d1RowsRead: 5_000_000,
  d1RowsWritten: 100_000,
  kvReads: 100_000,
  /** Writes to different keys; one write per second to the same key. */
  kvWrites: 1_000,
  kvDeletes: 1_000,
} as const;
export type DailyResource = keyof typeof DAILY_LIMITS;

/** Allowances on what is stored at any time. */
export const STORAGE_LIMITS = {
  /** Per database; the account may hold 10 databases and 5 GB in total. */
  d1DatabaseBytes: 500 * 1000 * 1000,
  d1AccountBytes: 5 * 1000 * 1000 * 1000,
  kvAccountBytes: 1000 * 1000 * 1000,
} as const;

/** Bounds on a single request or value. */
export const REQUEST_LIMITS = {
  cpuMsPerRequest: 10,
  memoryMiB: 128,
  d1RowBytes: 2_000_000,
  d1StatementBytes: 100_000,
  d1BoundParameters: 100,
  d1QueriesPerInvocation: 1_000,
  kvValueBytes: 25 * 1024 * 1024,
  kvOperationsPerInvocation: 1_000,
  requestBodyBytes: 100 * 1000 * 1000,
} as const;
