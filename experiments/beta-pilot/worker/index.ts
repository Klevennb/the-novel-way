import * as author from "./author-routes";
import type { Env } from "./bindings";
import { HttpError, json, parseAuthorization, type Context } from "./http";
import { MeteredStorage, requestedFaults, StorageRefused } from "./metered";
import { applySchema, burn, ping } from "./pilot-routes";
import * as reader from "./reader-routes";

type Handler = (context: Context, env: Env) => Promise<Response> | Response;
const HASH = "([0-9a-f]{64})";
const ID = "([0-9a-f-]{36})";

const ROUTES: [method: string, pattern: RegExp, handler: Handler][] = [
  ["GET", /^\/pilot\/ping$/, ping],
  ["POST", /^\/pilot\/schema$/, applySchema],
  ["POST", /^\/pilot\/burn\/([a-z0-9-]+)$/, burn],
  ["POST", /^\/rounds$/, author.createRound],
  ["POST", new RegExp(`^/rounds/${ID}/readers$`), author.addReader],
  ["PUT", new RegExp(`^/rounds/${ID}/chapters/${HASH}$`), author.putChapter],
  ["PUT", new RegExp(`^/rounds/${ID}/pictures/${HASH}$`), author.putPicture],
  ["GET", new RegExp(`^/rounds/${ID}/chapters/${HASH}$`), author.getOwnChapter],
  ["GET", new RegExp(`^/rounds/${ID}/pictures/${HASH}$`), author.getOwnPicture],
  ["POST", new RegExp(`^/rounds/${ID}/versions$`), author.publishVersion],
  ["GET", new RegExp(`^/rounds/${ID}/versions$`), author.getVersions],
  ["GET", new RegExp(`^/rounds/${ID}/feedback$`), author.listFeedback],
  ["POST", new RegExp(`^/rounds/${ID}/close$`), author.closeRound],
  ["DELETE", new RegExp(`^/rounds/${ID}$`), author.removeRound],
  ["GET", /^\/read\/manifest$/, reader.readManifest],
  ["GET", new RegExp(`^/read/chapters/${HASH}$`), reader.readChapter],
  ["GET", new RegExp(`^/read/pictures/${HASH}$`), reader.readPicture],
  ["POST", /^\/read\/feedback$/, reader.submitFeedback],
];

function route(method: string, path: string) {
  for (const [expected, pattern, handler] of ROUTES) {
    const match = pattern.exec(path);
    if (match && expected === method)
      return { handler, params: match.slice(1) };
  }
  return undefined;
}

/**
 * Failures carry a stable code and, for storage refusals, whether a retry
 * could succeed. Nothing in a failure echoes request content or credentials.
 */
function failure(storage: MeteredStorage, error: unknown): Response {
  if (error instanceof HttpError)
    return json(storage, { error: error.code, ...error.extra }, error.status);
  if (error instanceof StorageRefused)
    return json(
      storage,
      {
        error: "storage-refused",
        operation: error.operation,
        reason: error.reason,
        retryable: true,
        detail: error.detail,
      },
      503,
    );
  return json(storage, { error: "internal" }, 500);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const storage = new MeteredStorage(env, requestedFaults(env, request));
    const url = new URL(request.url);
    const auth = parseAuthorization(request, env.PILOT_SECRET);
    // Unauthenticated callers learn nothing, not even which paths exist.
    if (!auth) return json(storage, { error: "not-found" }, 404);
    const matched = route(request.method, url.pathname);
    if (!matched) return json(storage, { error: "not-found" }, 404);
    try {
      const context = {
        request,
        storage,
        url,
        params: matched.params,
        credential: auth.credential,
      };
      return await matched.handler(context, env);
    } catch (error) {
      return failure(storage, error);
    }
  },
};
