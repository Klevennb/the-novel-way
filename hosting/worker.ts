/**
 * Serves the built app's static files at their exact paths. Cloudflare runs
 * this only for `/` (see wrangler.jsonc): with `html_handling: "none"` the
 * platform no longer maps `/` to the bookshelf, so this answers it with
 * `index.html`, without a redirect, as `vite preview` does.
 */

/** The part of the static assets binding this Worker uses. */
export interface AssetsBinding {
  fetch(request: Request): Promise<Response>;
}

export interface Env {
  ASSETS: AssetsBinding;
}

const BOOKSHELF_PAGE = "/index.html";

export function serveApp(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname !== "/") return env.ASSETS.fetch(request);
  url.pathname = BOOKSHELF_PAGE;
  return env.ASSETS.fetch(new Request(url, request));
}

export default { fetch: serveApp };
