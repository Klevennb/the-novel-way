# Prepare complete, versioned application assets for offline reopening

Accepted for ticket 07. A build-only Vite plugin enumerates the final output,
including public files, emitted workers, fonts, and both HTML entry points.
It writes a same-origin service worker with a content-derived version and a
SHA-256 manifest. Installation caches and validates every resource before it
can activate. A failed installation leaves the previous worker in control.
Partial caches can be resumed, and startup checks the complete manifest rather
than treating registration alone as proof of readiness. Unexpected bytes,
including an HTML fallback for a missing asset, fail preparation.

The writing screen reports preparation, resource counts, readiness, unsupported
environments, and retryable failure independently of book loading. Preparation
is automatic on the production writing screen; development remains uncached.
The adapter only accesses service workers and asset caches. It never opens or
changes IndexedDB. Registration, installation, and verification share a
two-minute deadline and expose retry after a timeout. Worker errors retain
resource diagnostics in the console without logging manuscript content.
When essential HTML, JavaScript, or CSS is missing, the installed worker attempts
repair for at most fifteen seconds and then serves a self-contained recovery
page. This page needs no cached scripts or styles and offers online reopening.
When the ordinary screen can still load, it reports the failure and offers
online repair. Removing the worker/site data itself still requires an online visit.
The first visit needs a connection, and clearing browser site data revokes the
offline installation as well as potentially removing the book.

Asset installation never calls `skipWaiting` or reloads an existing tab. A new
worker waits until all tabs using the previous version close. The author is
told to save before closing; existing save, recovery, and navigation safeguards
remain responsible for drafts. Activation removes obsolete asset caches only
after the browser has released the previous worker's clients. Book schema
migrations and richer update recovery remain ticket 27; asset versions and
database versions are independent.

Hosting must use HTTPS (localhost is supported), a stable origin, and the root
paths already used by the app. Publish complete builds with old hashed assets
available during deployment; mismatched deployment bytes fail preparation
instead of mixing versions. HTTP failures and cache eviction do not imply that
manuscript data was lost. Core writing, backup/restore, and bundled PDF resources
remain local after preparation.

Production browser journeys cover offline navigation, PDF worker/font loading,
editing and reopening, partial preparation, evicted resources, waiting updates
with unsaved drafts, and full browser restarts with the HTTP server stopped.
Later features must extend these journeys for every new route/resource and any
new backup, transfer, or recovery representation. The manifest includes new
build files automatically; behavioral offline coverage must still be added.
