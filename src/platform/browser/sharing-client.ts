import type { z } from "zod";
import {
  activationSchema,
  keyReplacedSchema,
  serviceErrorSchema,
  sharedBookSchema,
  type Answer,
  type SharingService,
} from "../../features/beta-reading";

/** Long enough for a slow connection, short enough to offer a retry. */
export const SERVICE_TIMEOUT_MS = 15_000;

/**
 * The sharing service over HTTPS. Requests carry no cookies or referrer, and
 * nothing is cached. Any answer that is not a valid success or a known
 * refusal, including a network failure or timeout, is `unavailable`.
 */
export class HttpSharingService implements SharingService {
  readonly url: string;
  constructor(
    url: string,
    private readonly fetcher: typeof fetch = (input, init) =>
      fetch(input, init),
    private readonly timeoutMs = SERVICE_TIMEOUT_MS,
  ) {
    // Requests resolve against the address, so it must end in a slash.
    const base = new URL(url);
    if (!base.pathname.endsWith("/")) base.pathname += "/";
    this.url = base.href;
  }

  private async call<T>(
    method: "GET" | "POST" | "PUT",
    path: string,
    schema: z.ZodType<T>,
    options: { credential?: string; body?: unknown } = {},
  ): Promise<Answer<T>> {
    const headers: Record<string, string> = {};
    if (options.credential)
      headers.authorization = `Bearer ${options.credential}`;
    if (options.body !== undefined)
      headers["content-type"] = "application/json";
    let response: Response;
    try {
      response = await this.fetcher(new URL(path, this.url), {
        method,
        headers,
        body:
          options.body === undefined ? undefined : JSON.stringify(options.body),
        credentials: "omit",
        cache: "no-store",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch {
      return { ok: false, error: "unavailable" };
    }
    let parsed: unknown;
    try {
      parsed = await response.json();
    } catch {
      return { ok: false, error: "unavailable" };
    }
    if (response.ok) {
      const value = schema.safeParse(parsed);
      return value.success
        ? { ok: true, value: value.data }
        : { ok: false, error: "unavailable" };
    }
    const refusal = serviceErrorSchema.safeParse(parsed);
    return {
      ok: false,
      error: refusal.success ? refusal.data.error : "unavailable",
    };
  }

  redeem(code: string, installation: string) {
    return this.call("POST", "v1/activations", activationSchema, {
      body: { code, installation },
    });
  }
  installation(credential: string) {
    return this.call("GET", "v1/installation", activationSchema, {
      credential,
    });
  }
  enable(credential: string, request: Parameters<SharingService["enable"]>[1]) {
    return this.call("POST", "v1/books", sharedBookSchema, {
      credential,
      body: request,
    });
  }
  book(grant: string, bookId: string) {
    return this.call("GET", `v1/books/${bookId}`, sharedBookSchema, {
      credential: grant,
    });
  }
  recover(bookId: string, request: Parameters<SharingService["recover"]>[1]) {
    return this.call("POST", `v1/books/${bookId}/grants`, sharedBookSchema, {
      body: request,
    });
  }
  replaceKey(grant: string, bookId: string, recoveryKey: string) {
    return this.call(
      "PUT",
      `v1/books/${bookId}/recovery-key`,
      keyReplacedSchema,
      { credential: grant, body: { recoveryKey } },
    );
  }
}
