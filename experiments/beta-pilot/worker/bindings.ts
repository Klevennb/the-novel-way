/**
 * The subset of the Cloudflare D1 and KV binding APIs the pilot uses. Declared
 * here rather than installed, so the prototype typechecks with the root
 * configuration and stays replaceable.
 */
export interface D1Meta {
  rows_read: number;
  rows_written: number;
  size_after?: number;
}

export interface D1Result<T> {
  results: T[];
  meta: D1Meta;
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  all<T>(): Promise<D1Result<T>>;
  run(): Promise<D1Result<unknown>>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch(statements: D1PreparedStatement[]): Promise<D1Result<unknown>[]>;
}

export interface KVNamespace {
  get(key: string, type: "arrayBuffer"): Promise<ArrayBuffer | null>;
  put(key: string, value: ArrayBuffer | string): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface Env {
  DB: D1Database;
  PICTURES: KVNamespace;
  /** Gate for the whole pilot deployment; never a production credential. */
  PILOT_SECRET: string;
  /** `enabled` only in the local harness: honours injected storage faults. */
  FAULTS?: string;
  /** `enabled` only for the deliberate quota-exhaustion run. */
  BURN?: string;
}
