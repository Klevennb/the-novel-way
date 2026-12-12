export type OfflineState =
  | { kind: "preparing"; completed?: number; total?: number }
  | { kind: "ready"; updateWaiting: boolean; updateFailed?: boolean }
  | { kind: "failed" }
  | { kind: "unsupported" };

const PREPARATION_TIMEOUT_MS = 120_000;

function abortable<T>(operation: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const aborted = () => reject(signal.reason);
    signal.addEventListener("abort", aborted, { once: true });
    void operation
      .then(resolve, reject)
      .finally(() => signal.removeEventListener("abort", aborted));
    if (signal.aborted) aborted();
  });
}

function installed(worker: ServiceWorker, signal: AbortSignal): Promise<void> {
  let changed = () => {};
  const operation = new Promise<void>((resolve, reject) => {
    changed = () => {
      if (worker.state === "redundant") {
        worker.removeEventListener("statechange", changed);
        reject(new Error("Offline installation failed"));
      } else if (
        ["installed", "activating", "activated"].includes(worker.state)
      ) {
        worker.removeEventListener("statechange", changed);
        resolve();
      }
    };
    worker.addEventListener("statechange", changed);
    changed();
  });
  return abortable(operation, signal).finally(() =>
    worker.removeEventListener("statechange", changed),
  );
}

function verify(
  worker: ServiceWorker,
  report: (state: OfflineState) => void,
  signal: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const channel = new MessageChannel();
    const finish = (error?: Error) => {
      signal.removeEventListener("abort", aborted);
      channel.port1.close();
      if (error) reject(error);
      else resolve();
    };
    const aborted = () => finish(new Error("Offline preparation timed out"));
    signal.addEventListener("abort", aborted, { once: true });
    if (signal.aborted) {
      aborted();
      return;
    }
    channel.port1.onmessage = ({ data }) => {
      if (data?.kind === "progress") {
        report({
          kind: "preparing",
          completed: data.completed,
          total: data.total,
        });
      } else if (data?.kind === "ready") finish();
      else finish(new Error("Offline assets unavailable"));
    };
    worker.postMessage({ type: "PREPARE" }, [channel.port2]);
  });
}

function watchUpdates(
  registration: ServiceWorkerRegistration,
  worker: ServiceWorker,
  report: (state: OfflineState) => void,
): void {
  const watchUpdate = () => {
    const update = registration.installing;
    if (!update) return;
    void installed(update, AbortSignal.timeout(PREPARATION_TIMEOUT_MS)).then(
      () => report({ kind: "ready", updateWaiting: !!registration.waiting }),
      (error: unknown) => {
        console.warn(
          "Offline update installation failed",
          error instanceof Error ? error.message : "Unknown error",
        );
        report({ kind: "ready", updateWaiting: false, updateFailed: true });
      },
    );
  };
  registration.addEventListener("updatefound", watchUpdate);
  if (registration.installing && registration.installing !== worker)
    watchUpdate();
}

/** Asset caches only; this adapter never opens book storage or reloads pages. */
export async function prepareOffline(
  report: (state: OfflineState) => void,
): Promise<void> {
  if (!("serviceWorker" in navigator) || !isSecureContext) {
    report({ kind: "unsupported" });
    return;
  }
  report({ kind: "preparing" });
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(new Error("Offline preparation timed out")),
    PREPARATION_TIMEOUT_MS,
  );
  try {
    const registration = await abortable(
      navigator.serviceWorker.register("/offline-worker.js", {
        scope: "/",
        updateViaCache: "none",
      }),
      controller.signal,
    );
    // An installed controller is sufficient offline, even if checking for an
    // update cannot reach the server. Verify its assets before reporting ready.
    const worker =
      registration.active ?? registration.waiting ?? registration.installing;
    if (!worker) throw new Error("No offline worker available");
    await installed(worker, controller.signal);
    await verify(worker, report, controller.signal);
    report({ kind: "ready", updateWaiting: !!registration.waiting });
    watchUpdates(registration, worker, report);
  } catch (error) {
    console.error(
      "Offline preparation failed",
      error instanceof Error ? error.message : "Unknown error",
    );
    report({ kind: "failed" });
  } finally {
    clearTimeout(timer);
  }
}
