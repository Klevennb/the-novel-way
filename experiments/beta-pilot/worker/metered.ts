import type { D1Database, D1Meta, D1PreparedStatement, Env } from "./bindings";

/** What one request cost against each free-tier allowance. */
export interface Usage {
  d1Queries: number;
  d1RowsRead: number;
  d1RowsWritten: number;
  /** D1's reported database size after the last statement, if any. */
  d1SizeAfter?: number;
  kvReads: number;
  kvWrites: number;
  kvDeletes: number;
  kvBytesWritten: number;
}

export const FAULT_KINDS = [
  "d1.read",
  "d1.write",
  "kv.read",
  "kv.write",
] as const;
export type FaultKind = (typeof FAULT_KINDS)[number];

/**
 * A storage operation the platform refused. `limit` means the message looks
 * like an exhausted daily allowance; anything else is `unavailable`.
 */
export class StorageRefused extends Error {
  constructor(
    readonly operation: FaultKind,
    readonly reason: "limit" | "unavailable",
    readonly detail: string,
  ) {
    super(`${operation} refused: ${reason}`);
  }
}

const LIMIT_PATTERN = /limit|exceeded|quota|too many/i;
/** Platform messages name the operation, never stored content; bound them anyway. */
const DETAIL_LENGTH = 200;

function refused(operation: FaultKind, error: unknown): StorageRefused {
  if (error instanceof StorageRefused) return error;
  const message = error instanceof Error ? error.message : String(error);
  const reason = LIMIT_PATTERN.test(message) ? "limit" : "unavailable";
  return new StorageRefused(operation, reason, message.slice(0, DETAIL_LENGTH));
}

/** Storage that counts every operation and maps platform failures to one type. */
export class MeteredStorage {
  readonly usage: Usage = {
    d1Queries: 0,
    d1RowsRead: 0,
    d1RowsWritten: 0,
    kvReads: 0,
    kvWrites: 0,
    kvDeletes: 0,
    kvBytesWritten: 0,
  };

  constructor(
    private readonly env: Env,
    private readonly faults: ReadonlySet<FaultKind>,
  ) {}

  private record(meta: D1Meta) {
    this.usage.d1Queries++;
    this.usage.d1RowsRead += meta.rows_read;
    this.usage.d1RowsWritten += meta.rows_written;
    if (meta.size_after !== undefined) this.usage.d1SizeAfter = meta.size_after;
  }

  private guard(kind: FaultKind) {
    if (this.faults.has(kind))
      throw new StorageRefused(kind, "limit", `Injected ${kind} fault`);
  }

  private statement(sql: string, values: unknown[]): D1PreparedStatement {
    return this.env.DB.prepare(sql).bind(...values);
  }

  async query<T>(sql: string, ...values: unknown[]): Promise<T[]> {
    try {
      this.guard("d1.read");
      const result = await this.statement(sql, values).all<T>();
      this.record(result.meta);
      return result.results;
    } catch (error) {
      throw refused("d1.read", error);
    }
  }

  /** Statements that change rows, applied together as one D1 transaction. */
  async write(...statements: [string, ...unknown[]][]): Promise<void> {
    try {
      this.guard("d1.write");
      const db: D1Database = this.env.DB;
      const results = await db.batch(
        statements.map(([sql, ...values]) => this.statement(sql, values)),
      );
      for (const result of results) this.record(result.meta);
    } catch (error) {
      throw refused("d1.write", error);
    }
  }

  async getPicture(key: string): Promise<ArrayBuffer | null> {
    try {
      this.guard("kv.read");
      this.usage.kvReads++;
      return await this.env.PICTURES.get(key, "arrayBuffer");
    } catch (error) {
      throw refused("kv.read", error);
    }
  }

  async putPicture(key: string, bytes: ArrayBuffer | string): Promise<void> {
    try {
      this.guard("kv.write");
      this.usage.kvWrites++;
      await this.env.PICTURES.put(key, bytes);
      this.usage.kvBytesWritten +=
        typeof bytes === "string" ? bytes.length : bytes.byteLength;
    } catch (error) {
      throw refused("kv.write", error);
    }
  }

  async deletePicture(key: string): Promise<void> {
    try {
      this.guard("kv.write");
      this.usage.kvDeletes++;
      await this.env.PICTURES.delete(key);
    } catch (error) {
      throw refused("kv.write", error);
    }
  }
}

/** Faults are honoured only where the deployment explicitly enables them. */
export function requestedFaults(env: Env, request: Request): Set<FaultKind> {
  if (env.FAULTS !== "enabled") return new Set();
  const header = request.headers.get("x-pilot-fault") ?? "";
  return new Set(
    FAULT_KINDS.filter((kind) => header.split(",").includes(kind)),
  );
}
