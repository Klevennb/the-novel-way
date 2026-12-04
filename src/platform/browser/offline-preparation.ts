export type OfflineState =
  | { kind: "preparing"; completed?: number; total?: number }
  | { kind: "ready"; updateWaiting: boolean }
  | { kind: "failed" }
  | { kind: "unsupported" };

function installed(worker: ServiceWorker): Promise<void> {
  return new Promise((resolve, reject) => {
    const changed = () => {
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
}

function verify(
  worker: ServiceWorker,
  report: (state: OfflineState) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const channel = new MessageChannel();
    const finish = (error?: Error) => {
      clearTimeout(timer);
      channel.port1.close();
      if (error) reject(error);
      else resolve();
    };
    const timer = setTimeout(
      () => finish(new Error("Offline preparation timed out")),
      120_000,
    );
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

/** Asset caches only; this adapter never opens book storage or reloads pages. */
export async function prepareOffline(
  report: (state: OfflineState) => void,
): Promise<void> {
  if (!("serviceWorker" in navigator) || !isSecureContext) {
    report({ kind: "unsupported" });
    return;
  }
  report({ kind: "preparing" });
  try {
    const registration = await navigator.serviceWorker.register(
      "/offline-worker.js",
      {
        scope: "/",
        updateViaCache: "none",
      },
    );
    // An installed controller is sufficient offline, even if checking for an
    // update cannot reach the server. Verify its assets before reporting ready.
    const worker =
      registration.active ?? registration.waiting ?? registration.installing;
    if (!worker) throw new Error("No offline worker available");
    await installed(worker);
    await verify(worker, report);
    report({ kind: "ready", updateWaiting: !!registration.waiting });
    const watchUpdate = () => {
      const update = registration.installing;
      if (!update) return;
      void installed(update).then(
        () => {
          report({ kind: "ready", updateWaiting: !!registration.waiting });
        },
        (error: unknown) => {
          // The current version was verified; a failed update must not revoke it.
          console.warn(
            "Offline update installation failed",
            error instanceof Error ? error.message : "Unknown error",
          );
          report({ kind: "ready", updateWaiting: false });
        },
      );
    };
    registration.addEventListener("updatefound", watchUpdate);
    // Registration may have started an update before the current cache was
    // verified. Observe that worker too, rather than losing its state change.
    if (registration.installing && registration.installing !== worker)
      watchUpdate();
  } catch (error) {
    console.error(
      "Offline preparation failed",
      error instanceof Error ? error.message : "Unknown error",
    );
    report({ kind: "failed" });
  }
}
