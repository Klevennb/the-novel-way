import type { z } from "zod";
import {
  MAX_REQUEST_BYTES,
  SECRET_PATTERN,
  type ServiceError,
} from "../../src/features/beta-reading/sharing-contract";

/** Nothing the service returns may be cached by a browser or an intermediary. */
const PRIVATE_HEADERS = {
  "cache-control": "private, no-store",
  "content-type": "application/json; charset=utf-8",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
} as const;

export const STATUS: Record<ServiceError, number> = {
  "invalid-request": 400,
  "too-large": 413,
  "not-found": 404,
  "origin-not-allowed": 403,
  "invalid-code": 404,
  "code-spent": 409,
  "not-activated": 401,
  "book-exists": 409,
  "no-access": 401,
  "key-not-recognized": 401,
  "wrong-book": 409,
  "no-round": 404,
  "round-exists": 409,
  "round-name-taken": 409,
  "parts-missing": 409,
  "round-unpublished": 409,
  "round-published": 409,
  "round-closed": 409,
  "round-changed": 409,
  "deadline-passed": 422,
  "link-paused": 409,
  "link-full": 409,
  "link-replaced": 409,
  "link-changed": 409,
  "request-changed": 409,
  unavailable: 503,
};

/** A refusal with a fixed code; its message never carries request data. */
export class Refusal extends Error {
  constructor(readonly code: ServiceError) {
    super(code);
  }
}

export function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: PRIVATE_HEADERS,
  });
}
export const refusal = (code: ServiceError) =>
  json(STATUS[code], { error: code });

/**
 * An authorized part. It is served as an inert download that no
 * page can run or embed, and, like everything else, is never cached.
 */
export function partResponse(bytes: BodyInit, mediaType: string): Response {
  return new Response(bytes, {
    status: 200,
    headers: {
      ...PRIVATE_HEADERS,
      "content-type": mediaType,
      "content-security-policy": "default-src 'none'; sandbox",
      "content-disposition": "attachment",
    },
  });
}

/** The bearer secret, or undefined when the header is absent or malformed. */
export function bearer(request: Request): string | undefined {
  const match = /^Bearer (\S+)$/.exec(
    request.headers.get("authorization") ?? "",
  );
  const secret = match?.[1];
  return secret && SECRET_PATTERN.test(secret) ? secret : undefined;
}

/** The request's bytes, refusing a body larger than the limit. */
export async function bytesBody(
  request: Request,
  limit: number,
): Promise<Uint8Array> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > limit) throw new Refusal("too-large");
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.byteLength > limit) throw new Refusal("too-large");
  return bytes;
}

/** Read and validate a JSON body, refusing oversized or malformed input. */
export async function body<T>(
  request: Request,
  schema: z.ZodType<T, unknown>,
  limit = MAX_REQUEST_BYTES,
): Promise<T> {
  const bytes = await bytesBody(request, limit);
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new Refusal("invalid-request");
  }
  const result = schema.safeParse(parsed);
  if (!result.success) throw new Refusal("invalid-request");
  return result.data;
}

/** Hex SHA-256: the only form in which the service keeps any secret. */
export async function sha256Hex(input: string | Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    typeof input === "string"
      ? new TextEncoder().encode(input)
      : new Uint8Array(input),
  );
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}
