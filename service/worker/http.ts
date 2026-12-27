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

/** The bearer secret, or undefined when the header is absent or malformed. */
export function bearer(request: Request): string | undefined {
  const match = /^Bearer (\S+)$/.exec(
    request.headers.get("authorization") ?? "",
  );
  const secret = match?.[1];
  return secret && SECRET_PATTERN.test(secret) ? secret : undefined;
}

/** Read and validate a small JSON body, refusing oversized or malformed input. */
export async function body<T>(
  request: Request,
  schema: z.ZodType<T>,
): Promise<T> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > MAX_REQUEST_BYTES) throw new Refusal("too-large");
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength > MAX_REQUEST_BYTES) throw new Refusal("too-large");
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
export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text),
  );
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}
