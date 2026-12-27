import type { MeteredStorage } from "./metered";

/**
 * Every response is private: no browser, proxy or Cloudflare cache may keep a
 * copy that a later request could receive without its own access check.
 */
const PRIVATE_HEADERS = {
  "cache-control": "private, no-store",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
} as const;

/** Upload bounds, kept below the platform's own per-value limits. */
export const LIMITS = {
  /** D1 rejects rows over 2,000,000 bytes; leave room for the key columns. */
  chapterBytes: 1_900_000,
  /** The app's own picture limit, well below KV's 25 MiB value limit. */
  pictureBytes: 20 * 1024 * 1024,
  manifestBytes: 256 * 1024,
  feedbackBytes: 32 * 1024,
  nameLength: 120,
} as const;

export const PICTURE_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly extra: Record<string, unknown> = {},
  ) {
    super(code);
  }
}

export interface Context {
  request: Request;
  storage: MeteredStorage;
  /** The role credential after the pilot secret, if one was sent. */
  credential: string | undefined;
  params: string[];
  url: URL;
}

function headers(storage: MeteredStorage, type: string): Headers {
  const result = new Headers(PRIVATE_HEADERS);
  result.set("content-type", type);
  result.set("x-pilot-usage", JSON.stringify(storage.usage));
  return result;
}

export const json = (storage: MeteredStorage, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: headers(storage, "application/json"),
  });

export const bytes = (
  storage: MeteredStorage,
  body: ArrayBuffer,
  type: string,
) => new Response(body, { headers: headers(storage, type) });

/**
 * `Authorization: Pilot <secret> [credential]`. Keeping secrets in one header,
 * never the URL, keeps them out of request logs, history and referrers.
 */
export function parseAuthorization(
  request: Request,
  secret: string,
): { credential: string | undefined } | undefined {
  const [scheme, given, credential, ...rest] = (
    request.headers.get("authorization") ?? ""
  ).split(" ");
  if (scheme !== "Pilot" || rest.length || !given) return undefined;
  if (!secret || !timingSafeEqual(given, secret)) return undefined;
  return { credential: credential || undefined };
}

function timingSafeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index++)
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return difference === 0;
}

export async function sha256Hex(data: ArrayBuffer | string): Promise<string> {
  const input =
    typeof data === "string" ? new TextEncoder().encode(data) : data;
  const digest = await crypto.subtle.digest("SHA-256", input);
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

/** A 256-bit random credential, shown once and stored only as a hash. */
export function newCredential(): string {
  const random = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...random))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

/** Read a body only after its declared length fits the bound. */
export async function boundedBody(
  request: Request,
  limit: number,
): Promise<ArrayBuffer> {
  const declared = Number(request.headers.get("content-length") ?? "NaN");
  if (Number.isFinite(declared) && declared > limit)
    throw new HttpError(413, "too-large", { limit });
  const body = await request.arrayBuffer();
  if (body.byteLength > limit) throw new HttpError(413, "too-large", { limit });
  return body;
}

export async function boundedJson(
  request: Request,
  limit: number,
): Promise<unknown> {
  const body = await boundedBody(request, limit);
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body));
  } catch {
    throw new HttpError(400, "invalid-json");
  }
}

export const SHA256 = /^[0-9a-f]{64}$/;
