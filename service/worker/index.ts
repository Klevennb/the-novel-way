import {
  bookStatus,
  enableBook,
  installationStatus,
  recoverBook,
  redeemCode,
  replaceRecoveryKey,
  type Context,
} from "./access-routes";
import type { Env } from "./bindings";
import { Refusal, refusal } from "./http";

type Route = (context: Context, bookId: string) => Promise<Response>;
const BOOK_PATH =
  /^\/v1\/books\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(\/grants|\/recovery-key)?$/;

function route(method: string, path: string): [Route, string] | undefined {
  if (method === "POST" && path === "/v1/activations") return [redeemCode, ""];
  if (method === "GET" && path === "/v1/installation")
    return [installationStatus, ""];
  if (method === "POST" && path === "/v1/books") return [enableBook, ""];
  const match = BOOK_PATH.exec(path);
  if (!match?.[1]) return undefined;
  const rest = match[2] ?? "";
  if (method === "GET" && rest === "") return [bookStatus, match[1]];
  if (method === "POST" && rest === "/grants") return [recoverBook, match[1]];
  if (method === "PUT" && rest === "/recovery-key")
    return [replaceRecoveryKey, match[1]];
  return undefined;
}

/** CORS for the configured app origins only; requests without Origin are not browsers. */
function corsHeaders(
  env: Env,
  origin: string | null,
): Record<string, string> | undefined {
  if (origin === null) return {};
  if (!env.APP_ORIGINS.split(/\s+/).includes(origin)) return undefined;
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET, POST, PUT",
    "access-control-allow-headers": "authorization, content-type",
    "access-control-max-age": "600",
    vary: "Origin",
  };
}

async function handle(request: Request, env: Env): Promise<Response> {
  const found = route(request.method, new URL(request.url).pathname);
  if (!found) return refusal("not-found");
  const [handler, bookId] = found;
  try {
    return await handler(
      { db: env.DB, request, now: new Date().toISOString() },
      bookId,
    );
  } catch (error) {
    if (error instanceof Refusal) return refusal(error.code);
    // Storage refused or failed. The cause is not logged: logs are off, and
    // a message could carry request data.
    return refusal("unavailable");
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const cors = corsHeaders(env, request.headers.get("origin"));
    if (!cors) return refusal("origin-not-allowed");
    if (request.method === "OPTIONS")
      return new Response(null, { status: 204, headers: cors });
    const response = await handle(request, env);
    for (const [name, value] of Object.entries(cors))
      response.headers.set(name, value);
    return response;
  },
};
