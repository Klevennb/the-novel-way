import type { z } from "zod";
import {
  activationSchema,
  admissionSchema,
  generalOfferSchema,
  requestStatusSchema,
  keyReplacedSchema,
  readerAccessSchema,
  serviceErrorSchema,
  sharedBookSchema,
  type Answer,
  type GeneralInvitationService,
  type PersonalReadingService,
  type SharingService,
} from "../../features/beta-reading";
import { HttpRoundService, PART_TIMEOUT_MS } from "./sharing-round-client";

/** Long enough for a slow connection, short enough to offer a retry. */
export const SERVICE_TIMEOUT_MS = 15_000;

type Method = "GET" | "POST" | "PUT" | "DELETE";
export interface SendOptions {
  credential?: string;
  /** JSON to send, or raw bytes with their media type. */
  body?: unknown;
  bytes?: { mediaType: string; body: Uint8Array };
  timeoutMs?: number;
}

const unavailable = { ok: false, error: "unavailable" } as const;

/**
 * Requests to the sharing service. They carry no cookies or referrer, and
 * nothing is cached. Any answer that is not a valid success or a known
 * refusal, including a network failure or timeout, is `unavailable`.
 */
export class ServiceTransport {
  readonly url: string;
  constructor(
    url: string,
    private readonly fetcher: typeof fetch,
    private readonly timeoutMs: number,
  ) {
    // Requests resolve against the address, so it must end in a slash.
    const base = new URL(url);
    if (!base.pathname.endsWith("/")) base.pathname += "/";
    this.url = base.href;
  }

  private async send(
    method: Method,
    path: string,
    options: SendOptions,
  ): Promise<Response | undefined> {
    const headers: Record<string, string> = {};
    if (options.credential)
      headers.authorization = `Bearer ${options.credential}`;
    let body: BodyInit | undefined;
    if (options.bytes) {
      headers["content-type"] = options.bytes.mediaType;
      body = new Uint8Array(options.bytes.body);
    } else if (options.body !== undefined) {
      headers["content-type"] = "application/json";
      body = JSON.stringify(options.body);
    }
    try {
      return await this.fetcher(new URL(path, this.url), {
        method,
        headers,
        body,
        credentials: "omit",
        redirect: "error",
        cache: "no-store",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(options.timeoutMs ?? this.timeoutMs),
      });
    } catch {
      return undefined;
    }
  }

  private static async refusal(response: Response): Promise<Answer<never>> {
    let parsed: unknown;
    try {
      parsed = await response.json();
    } catch {
      return unavailable;
    }
    const refusal = serviceErrorSchema.safeParse(parsed);
    return refusal.success
      ? { ok: false, error: refusal.data.error }
      : unavailable;
  }

  async call<T>(
    method: Method,
    path: string,
    schema: z.ZodType<T>,
    options: SendOptions = {},
  ): Promise<Answer<T>> {
    const response = await this.send(method, path, options);
    if (!response) return unavailable;
    if (!response.ok) return ServiceTransport.refusal(response);
    let parsed: unknown;
    try {
      parsed = await response.json();
    } catch {
      return unavailable;
    }
    const value = schema.safeParse(parsed);
    return value.success ? { ok: true, value: value.data } : unavailable;
  }

  /** A raw download, such as a stored part. */
  async bytes(path: string, options: SendOptions): Promise<Answer<Uint8Array>> {
    const response = await this.send("GET", path, options);
    if (!response) return unavailable;
    if (!response.ok) return ServiceTransport.refusal(response);
    try {
      return { ok: true, value: new Uint8Array(await response.arrayBuffer()) };
    } catch {
      return unavailable;
    }
  }
}

export function generalInvitationService(
  url: string,
  link: string,
  fetcher: typeof fetch = (input, init) => fetch(input, init),
): GeneralInvitationService {
  const transport = new ServiceTransport(url, fetcher, SERVICE_TIMEOUT_MS);
  return {
    inspect: () =>
      transport.call("GET", "v1/general", generalOfferSchema, {
        credential: link,
      }),
    apply: (credential, details) =>
      transport.call("POST", "v1/access-request", requestStatusSchema, {
        credential: link,
        body: { credential, ...details },
      }),
    status: (credential) =>
      transport.call("GET", "v1/access-request", requestStatusSchema, {
        credential,
      }),
    join: (credential, displayName) =>
      transport.call("POST", "v1/general", admissionSchema, {
        credential: link,
        body: { credential, displayName },
      }),
    reading: (credential) => personalReadingService(url, credential, fetcher),
  };
}

export function personalReadingService(
  url: string,
  credential: string,
  fetcher: typeof fetch = (input, init) => fetch(input, init),
): PersonalReadingService {
  const transport = new ServiceTransport(url, fetcher, SERVICE_TIMEOUT_MS);
  return {
    open: () =>
      transport.call("GET", "v1/reading", readerAccessSchema, { credential }),
    part: (sha256) =>
      transport.bytes(`v1/reading/parts/${sha256}`, {
        credential,
        timeoutMs: PART_TIMEOUT_MS,
      }),
  };
}

/** The sharing service over HTTPS. */
export class HttpSharingService implements SharingService {
  readonly url: string;
  readonly rounds: HttpRoundService;
  private readonly transport: ServiceTransport;
  constructor(
    url: string,
    fetcher: typeof fetch = (input, init) => fetch(input, init),
    timeoutMs = SERVICE_TIMEOUT_MS,
  ) {
    this.transport = new ServiceTransport(url, fetcher, timeoutMs);
    this.url = this.transport.url;
    this.rounds = new HttpRoundService(this.transport);
  }

  redeem(code: string, installation: string) {
    return this.transport.call("POST", "v1/activations", activationSchema, {
      body: { code, installation },
    });
  }
  installation(credential: string) {
    return this.transport.call("GET", "v1/installation", activationSchema, {
      credential,
    });
  }
  enable(credential: string, request: Parameters<SharingService["enable"]>[1]) {
    return this.transport.call("POST", "v1/books", sharedBookSchema, {
      credential,
      body: request,
    });
  }
  book(grant: string, bookId: string) {
    return this.transport.call("GET", `v1/books/${bookId}`, sharedBookSchema, {
      credential: grant,
    });
  }
  recover(bookId: string, request: Parameters<SharingService["recover"]>[1]) {
    return this.transport.call(
      "POST",
      `v1/books/${bookId}/grants`,
      sharedBookSchema,
      { body: request },
    );
  }
  replaceKey(grant: string, bookId: string, recoveryKey: string) {
    return this.transport.call(
      "PUT",
      `v1/books/${bookId}/recovery-key`,
      keyReplacedSchema,
      { credential: grant, body: { recoveryKey } },
    );
  }
}
