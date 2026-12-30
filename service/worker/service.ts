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
import {
  applyForAccess,
  checkRequest,
  decideRequest,
  pendingRequests,
} from "./access-request-routes";
import { Refusal, refusal } from "./http";
import {
  configureGeneral,
  inspectGeneral,
  joinGeneral,
} from "./general-routes";
import { inviteReader, openReading, readerPart } from "./reader-routes";
import type { RoundParams } from "./round-records";
import {
  closeRound,
  discardRound,
  readPart,
  roundRecord,
} from "./round-routes";
import { changeDeadline, reopenRound } from "./round-schedule-routes";
import { createRound, publishRound, putPart } from "./round-upload-routes";

type Route = (context: Context, params: RoundParams) => Promise<Response>;
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const BOOK_PATH = new RegExp(
  `^/v1/books/(${UUID})(?:(/grants|/recovery-key)|/rounds/(${UUID})(/parts/([0-9a-f]{64})|/publication|/closure|/deadline|/reopening|/readers|/general|/requests)?)?$`,
);
const bookRoute =
  (handler: (context: Context, bookId: string) => Promise<Response>): Route =>
  (context, params) =>
    handler(context, params.bookId);

const ROUND_ROUTES: Record<string, Route | undefined> = {
  "PUT ": createRound,
  "GET ": roundRecord,
  "DELETE ": discardRound,
  "POST /publication": publishRound,
  "POST /closure": closeRound,
  "PUT /deadline": changeDeadline,
  "POST /reopening": reopenRound,
  "POST /readers": inviteReader,
  "PUT /general": configureGeneral,
  "GET /requests": pendingRequests,
  "PUT /requests": decideRequest,
  "PUT /parts": putPart,
  "GET /parts": readPart,
};
const BOOK_ROUTES: Record<string, Route | undefined> = {
  "GET ": bookRoute(bookStatus),
  "POST /grants": bookRoute(recoverBook),
  "PUT /recovery-key": bookRoute(replaceRecoveryKey),
};
const NO_PARAMS: RoundParams = { bookId: "", roundId: "", sha256: "" };

function route(method: string, path: string): [Route, RoundParams] | undefined {
  if (method === "POST" && path === "/v1/access-request")
    return [applyForAccess, NO_PARAMS];
  if (method === "GET" && path === "/v1/access-request")
    return [checkRequest, NO_PARAMS];
  if (method === "GET" && path === "/v1/general")
    return [inspectGeneral, NO_PARAMS];
  if (method === "POST" && path === "/v1/general")
    return [joinGeneral, NO_PARAMS];
  if (method === "GET" && path === "/v1/reading")
    return [openReading, NO_PARAMS];
  const part = /^\/v1\/reading\/parts\/([0-9a-f]{64})$/.exec(path)?.[1];
  if (method === "GET" && part)
    return [readerPart, { ...NO_PARAMS, sha256: part }];
  if (method === "POST" && path === "/v1/activations")
    return [redeemCode, NO_PARAMS];
  if (method === "GET" && path === "/v1/installation")
    return [installationStatus, NO_PARAMS];
  if (method === "POST" && path === "/v1/books") return [enableBook, NO_PARAMS];
  const match = BOOK_PATH.exec(path);
  const bookId = match?.[1];
  if (!match || !bookId) return undefined;
  const [, , bookRest = "", roundId, roundRest = "", sha256 = ""] = match;
  const params = { bookId, roundId: roundId ?? "", sha256 };
  const routes = roundId ? ROUND_ROUTES : BOOK_ROUTES;
  const rest = roundId
    ? roundRest.replace(/^\/parts\/.*$/, "/parts")
    : bookRest;
  const handler = routes[`${method} ${rest}`];
  return handler ? [handler, params] : undefined;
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
    "access-control-allow-methods": "GET, POST, PUT, DELETE",
    "access-control-allow-headers": "authorization, content-type",
    "access-control-max-age": "600",
    vary: "Origin",
  };
}

async function handle(
  request: Request,
  env: Env,
  clock: () => string,
): Promise<Response> {
  const found = route(request.method, new URL(request.url).pathname);
  if (!found) return refusal("not-found");
  const [handler, params] = found;
  try {
    return await handler(
      {
        db: env.DB,
        pictures: env.PICTURES,
        request,
        now: clock(),
        clock,
      },
      params,
    );
  } catch (error) {
    if (error instanceof Refusal) return refusal(error.code);
    // Storage refused or failed. The cause is not logged: logs are off, and
    // a message could carry request data.
    return refusal("unavailable");
  }
}

/**
 * The service on `clock`. Each request reads it once, as `now`, so its
 * checks agree; a check after a slow read uses the clock again. Deadlines
 * are enforced by this clock alone.
 */
export function createService(clock: () => Date) {
  return {
    async fetch(request: Request, env: Env): Promise<Response> {
      const cors = corsHeaders(env, request.headers.get("origin"));
      if (!cors) return refusal("origin-not-allowed");
      if (request.method === "OPTIONS")
        return new Response(null, { status: 204, headers: cors });
      const response = await handle(request, env, () => clock().toISOString());
      for (const [name, value] of Object.entries(cors))
        response.headers.set(name, value);
      return response;
    },
  };
}
