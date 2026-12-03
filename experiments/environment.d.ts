interface Performance {
  /** Chromium-only main-thread JS heap estimate, not total process/worker memory. */
  memory?: { usedJSHeapSize: number };
}
