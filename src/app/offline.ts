import {
  prepareOffline,
  type OfflineState,
} from "../platform/browser/offline-preparation";

export function mountOffline(root: HTMLElement): void {
  root.innerHTML = `<p id="offline-message" aria-live="polite"></p><button id="offline-retry" hidden>Prepare offline use</button>`;
  const message = root.querySelector<HTMLElement>("#offline-message");
  const retry = root.querySelector<HTMLButtonElement>("#offline-retry");
  if (!message || !retry) throw new Error("Offline controls missing");
  const report = (state: OfflineState) => {
    retry.hidden = state.kind !== "failed";
    switch (state.kind) {
      case "preparing":
        message.textContent = state.total
          ? `Preparing offline use: ${state.completed} of ${state.total} resources.`
          : "Preparing offline use. Keep this page open; the first preparation requires a connection.";
        break;
      case "ready":
        message.textContent =
          "Ready to reopen offline on this device." +
          (state.updateWaiting
            ? " An update is ready. Save your writing, then close all app tabs and reopen to use it."
            : "") +
          (state.updateFailed
            ? " An update could not be installed safely. Your current version and book are preserved. Download a full backup, check storage space and use an app version compatible with your data before retrying online."
            : "");
        break;
      case "failed":
        message.textContent =
          "Offline preparation is incomplete. Connect to the internet, check available browser storage, and choose Prepare offline use to retry. Your book has not been changed.";
        break;
      case "unsupported":
        message.textContent =
          "Offline reopening is unavailable in this browser. Open the app over HTTPS or localhost in Chrome or Firefox, then prepare it online first.";
    }
  };
  retry.addEventListener("click", () => {
    void prepareOffline(report);
  });
  void prepareOffline(report);
}
