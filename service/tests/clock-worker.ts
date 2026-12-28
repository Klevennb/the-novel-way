import type { Env } from "../worker/bindings";
import { createService } from "../worker/service";

/**
 * The sharing service on a clock that tests can move, for checking
 * deadlines just before, at and after they pass. Only test runs use this
 * entry point; the deployed worker (`worker/index.ts`) has no such route.
 *
 *   PUT /__test/clock {"now": "<ISO time>"}  the clock stops at this time
 *   PUT /__test/clock {"now": null}          back to the real time
 */
let stopped: string | undefined;
const service = createService(() =>
  stopped === undefined ? new Date() : new Date(stopped),
);

async function setClock(request: Request): Promise<Response> {
  const { now } = (await request.json()) as { now?: unknown };
  if (
    now !== null &&
    (typeof now !== "string" || Number.isNaN(Date.parse(now)))
  )
    return new Response("Expected an ISO time or null.", { status: 400 });
  stopped = now === null ? undefined : now;
  return new Response(null, { status: 204 });
}

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === "/__test/clock" && request.method === "PUT")
      return setClock(request);
    return service.fetch(request, env);
  },
};
