import type { Usage } from "../worker/metered";
import type { UploadPlan } from "./round-upload";

/** One request as the harness observed it. */
export interface Observation {
  operation: string;
  status: number;
  ms: number;
  requestBytes: number;
  responseBytes: number;
  /** Absent when the platform answered instead of the Worker (for example 1027). */
  usage?: Usage;
}

export type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

export interface ApiResult<T> {
  ok: boolean;
  status: number;
  body: T;
}

/** A response the service did not produce as JSON, such as an error page. */
export interface PlatformFailure {
  error: "platform";
  text: string;
}

/**
 * A thin client for the prototype API. It records every request, so the same
 * code measures the local harness and the deployment.
 */
export class PilotClient {
  readonly observations: Observation[] = [];

  constructor(
    private readonly base: string,
    private readonly secret: string,
    private readonly fetcher: Fetcher,
  ) {}

  async call<T>(
    operation: string,
    method: string,
    path: string,
    options: {
      credential?: string;
      body?: Uint8Array | string;
      type?: string;
      headers?: Record<string, string>;
    } = {},
  ): Promise<ApiResult<T | PlatformFailure>> {
    const headers: Record<string, string> = {
      authorization: ["Pilot", this.secret, options.credential]
        .filter(Boolean)
        .join(" "),
      ...options.headers,
    };
    if (options.type) headers["content-type"] = options.type;
    const body =
      typeof options.body === "string"
        ? new TextEncoder().encode(options.body)
        : options.body;
    const started = performance.now();
    const response = await this.fetcher(`${this.base}${path}`, {
      method,
      headers,
      ...(body ? { body: new Uint8Array(body) } : {}),
    });
    const payload = new Uint8Array(await response.arrayBuffer());
    const usageHeader = response.headers.get("x-pilot-usage");
    this.observations.push({
      operation,
      status: response.status,
      ms: performance.now() - started,
      requestBytes: body?.byteLength ?? 0,
      responseBytes: payload.byteLength,
      ...(usageHeader ? { usage: JSON.parse(usageHeader) as Usage } : {}),
    });
    const type = response.headers.get("content-type") ?? "";
    const text = new TextDecoder().decode(payload);
    if (!type.startsWith("application/json") || !usageHeader)
      return {
        ok: false,
        status: response.status,
        body: { error: "platform", text: text.slice(0, 500) },
      };
    return {
      ok: response.ok,
      status: response.status,
      body: JSON.parse(text) as T,
    };
  }

  /** Fetch raw bytes, for pictures. */
  async bytes(
    operation: string,
    path: string,
    credential: string,
  ): Promise<{ status: number; bytes: Uint8Array; type: string }> {
    const started = performance.now();
    const response = await this.fetcher(`${this.base}${path}`, {
      method: "GET",
      headers: { authorization: `Pilot ${this.secret} ${credential}` },
    });
    const bytes = new Uint8Array(await response.arrayBuffer());
    const usageHeader = response.headers.get("x-pilot-usage");
    this.observations.push({
      operation,
      status: response.status,
      ms: performance.now() - started,
      requestBytes: 0,
      responseBytes: bytes.byteLength,
      ...(usageHeader ? { usage: JSON.parse(usageHeader) as Usage } : {}),
    });
    return {
      status: response.status,
      bytes,
      type: response.headers.get("content-type") ?? "",
    };
  }
}

/** Throw unless the call succeeded; the harness then reports the response. */
export function expectOk<T>(
  result: ApiResult<T | PlatformFailure>,
  what: string,
): T {
  if (!result.ok)
    throw new Error(
      `${what} failed with ${result.status}: ${JSON.stringify(result.body)}`,
    );
  return result.body as T;
}

export interface UploadOutcome {
  published?: number;
  /** Why the version stayed unpublished, if it did. */
  stopped?: { status: number; body: unknown };
}

/**
 * Upload every part, then ask the service to publish. Any refused part stops
 * the upload before publication, so readers never see a partial version.
 */
export async function shareVersion(
  client: PilotClient,
  roundId: string,
  authorKey: string,
  plan: UploadPlan,
  concurrency = 6,
  headers: Record<string, string> = {},
): Promise<UploadOutcome> {
  if (plan.unavailable.length)
    return {
      stopped: {
        status: 0,
        body: { error: "pictures-unavailable", assetIds: plan.unavailable },
      },
    };
  const jobs = [
    ...plan.pictures.map(
      (part) => () =>
        client.call(
          "upload picture",
          "PUT",
          `/rounds/${roundId}/pictures/${part.sha256}`,
          {
            credential: authorKey,
            body: part.body,
            type: part.mediaType,
            headers,
          },
        ),
    ),
    ...plan.chapters.map(
      (part) => () =>
        client.call(
          "upload chapter",
          "PUT",
          `/rounds/${roundId}/chapters/${part.sha256}`,
          {
            credential: authorKey,
            body: part.body,
            type: "application/json",
            headers,
          },
        ),
    ),
  ];
  const failures = await runPool(jobs, concurrency);
  const failed = failures.find((result) => !result.ok);
  if (failed) return { stopped: { status: failed.status, body: failed.body } };
  const publish = await client.call<{ version: number }>(
    "publish version",
    "POST",
    `/rounds/${roundId}/versions`,
    {
      credential: authorKey,
      body: JSON.stringify(plan.manifest),
      type: "application/json",
      headers,
    },
  );
  if (!publish.ok)
    return { stopped: { status: publish.status, body: publish.body } };
  return { published: (publish.body as { version: number }).version };
}

/** Run jobs with bounded concurrency, keeping their results in order. */
export async function runPool<T>(
  jobs: (() => Promise<T>)[],
  concurrency: number,
): Promise<T[]> {
  const results: T[] = new Array(jobs.length);
  let next = 0;
  const lanes = Array.from(
    { length: Math.min(concurrency, jobs.length) },
    async () => {
      while (next < jobs.length) {
        const index = next++;
        const job = jobs[index];
        if (job) results[index] = await job();
      }
    },
  );
  await Promise.all(lanes);
  return results;
}
