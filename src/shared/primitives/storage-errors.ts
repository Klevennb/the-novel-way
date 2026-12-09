/** Storage layers may wrap the browser's quota error; look through causes. */
export function isQuotaFailure(error: unknown): boolean {
  for (let cause = error, depth = 0; depth < 4; depth++) {
    if (typeof cause !== "object" || cause === null) return false;
    if ("name" in cause && cause.name === "QuotaExceededError") return true;
    cause =
      "inner" in cause ? cause.inner : "cause" in cause ? cause.cause : null;
  }
  return false;
}
