import { TRASH_RETENTION_DAYS, type TrashItem } from "../book";
import { setLiveText } from "../../shared/ui/live-text";
import {
  durabilityMessage,
  type StorageDurability,
} from "./storage-durability";
import {
  megabytes,
  storagePressure,
  type PictureCleanup,
  type StorageMaintenance,
} from "./storage-cleanup";

export interface StorageViewPorts {
  maintenance: StorageMaintenance;
  durability?: StorageDurability;
  now(): string;
  /** Trash of the open book, or null when no writable book is open. */
  trash(): TrashItem[] | null;
  /** Permanently remove eligible trash through the writing session. */
  purgeTrash(): Promise<number>;
  /** Flush writing and refuse while unsaved editor work needs attention. */
  prepare(): Promise<void>;
}
export interface StorageView {
  refresh(): Promise<void>;
  /** Show cleanup choices after a storage failure elsewhere. */
  showPressure(): void;
}

const KIND_LABELS: Record<TrashItem["kind"], string> = {
  chapter: "Chapter",
  card: "Idea card",
  connection: "Idea connection",
  map: "Mind map",
  branch: "Mind-map branch",
};
const day = (instant: string) => instant.slice(0, 10);
const PRESSURE_TEXT =
  "Browser storage is nearly full. Nothing is removed automatically. You can download a full backup, remove restore points you no longer need, permanently remove expired trash or reclaim unused picture files below.";

export function mountStorageView(
  root: HTMLElement,
  ports: StorageViewPorts,
): StorageView {
  root.innerHTML = `<section aria-labelledby="storage-title"><h2 id="storage-title">Storage and cleanup</h2>
    <p id="storage-usage"></p><p id="storage-pressure" role="alert"></p>
    <p id="storage-durability" aria-live="polite"></p><button id="storage-persist" hidden>Request persistent storage</button>
    <p>Browser data can still be cleared, even with persistent storage. Persistence is not a backup. Keep full backups outside this browser.</p>
    <h3>Trash</h3><p>Removed chapters, idea cards, connections, mind maps and branches are kept at least ${TRASH_RETENTION_DAYS} days. After that they stay until you choose to remove them permanently.</p>
    <p id="trash-summary"></p><ul id="trash-items" aria-label="Items in trash"></ul>
    <button id="purge-trash">Permanently remove expired trash</button>
    <h3>Picture files</h3><p id="picture-summary"></p>
    <button id="reclaim-pictures">Reclaim unused picture files</button>
    <button id="storage-check">Check storage again</button>
    <p id="storage-status" aria-live="polite"></p><p id="storage-error" role="alert"></p></section>
    <dialog id="purge-dialog" aria-labelledby="purge-title"><h2 id="purge-title">Permanently remove expired trash</h2><p data-count></p>
    <p>These items have been in the trash for at least ${TRASH_RETENTION_DAYS} days. Removing them cannot be undone here; earlier restore points and downloaded backups still contain them.</p>
    <button id="purge-cancel" autofocus>Cancel</button><button id="purge-confirm" data-danger>Remove permanently</button></dialog>
    <dialog id="reclaim-dialog" aria-labelledby="reclaim-title"><h2 id="reclaim-title">Reclaim unused picture files</h2><p data-count></p>
    <p>Only files that no chapter, trash item, restore point or interrupted restore uses are removed, and none added in the last day.</p>
    <button id="reclaim-cancel" autofocus>Cancel</button><button id="reclaim-confirm" data-danger>Reclaim files</button></dialog>`;
  function element<T extends HTMLElement>(selector: string): T {
    const found = root.querySelector<T>(selector);
    if (!found) throw new Error(`Storage control missing: ${selector}`);
    return found;
  }
  const status = element<HTMLElement>("#storage-status");
  const error = element<HTMLElement>("#storage-error");
  const pressure = element<HTMLElement>("#storage-pressure");
  const purge = element<HTMLButtonElement>("#purge-trash");
  const reclaim = element<HTMLButtonElement>("#reclaim-pictures");
  const purgeDialog = element<HTMLDialogElement>("#purge-dialog");
  const reclaimDialog = element<HTMLDialogElement>("#reclaim-dialog");
  let eligible = 0;
  let unused: PictureCleanup = { count: 0, bytes: 0 };
  let busy = false;
  const report = (cause: unknown) => {
    console.error(
      "Storage action failed",
      cause instanceof Error ? cause.name : "Unknown error",
    );
    const detail =
      cause instanceof Error &&
      /^(Some stored|Take editing|Save or download|Removed items)/.test(
        cause.message,
      )
        ? ` ${cause.message}`
        : "";
    error.textContent = `The storage action could not finish. Nothing was removed.${detail}`;
  };
  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    busy = true;
    error.textContent = "";
    try {
      await action();
    } catch (cause) {
      report(cause);
    } finally {
      busy = false;
    }
  };
  function renderTrash(): void {
    const items = ports.trash();
    const list = element<HTMLUListElement>("#trash-items");
    const now = Date.parse(ports.now());
    const expired = (item: TrashItem) => Date.parse(item.eligibleAt) <= now;
    eligible = items?.filter(expired).length ?? 0;
    purge.disabled = eligible === 0;
    element("#trash-summary").textContent = items
      ? `${items.length} item${items.length === 1 ? "" : "s"} in trash; ${eligible} eligible for permanent removal.`
      : "Open the book for writing to manage its trash.";
    list.replaceChildren(
      ...(items ?? []).map((item) =>
        Object.assign(document.createElement("li"), {
          textContent: `${KIND_LABELS[item.kind]}: ${item.title || "Untitled"} · removed ${day(item.removedAt)} · ${expired(item) ? "eligible for permanent removal" : `kept until at least ${day(item.eligibleAt)}`}`,
        }),
      ),
    );
  }
  async function refresh(): Promise<void> {
    renderTrash();
    if (ports.durability) {
      try {
        renderDurability(await ports.durability.status());
      } catch (cause) {
        console.warn(
          "Could not check storage persistence",
          cause instanceof Error ? cause.name : "Unknown error",
        );
        element("#storage-durability").textContent =
          "Could not check storage persistence. You can retry the request.";
        element<HTMLButtonElement>("#storage-persist").hidden = false;
      }
    }
    const estimate = await ports.maintenance.estimate();
    element("#storage-usage").textContent = estimate
      ? `This site is using ${megabytes(estimate.usage)} of about ${megabytes(estimate.quota)} the browser allows it.`
      : "This browser does not report how much storage the site uses.";
    setLiveText(
      pressure,
      storagePressure(estimate) === "high" ? PRESSURE_TEXT : "",
    );
    unused = await ports.maintenance.unusedPictures(ports.now());
    reclaim.disabled = unused.count === 0;
    element("#picture-summary").textContent = unused.count
      ? `${unused.count} unused picture file${unused.count === 1 ? "" : "s"} (${megabytes(unused.bytes)}) can be reclaimed.`
      : "No unused picture files to reclaim.";
  }
  purge.addEventListener("click", () => {
    element("#purge-dialog [data-count]").textContent =
      `${eligible} item${eligible === 1 ? "" : "s"} will be removed permanently.`;
    purgeDialog.showModal();
  });
  reclaim.addEventListener("click", () => {
    element("#reclaim-dialog [data-count]").textContent =
      `${unused.count} file${unused.count === 1 ? "" : "s"} (${megabytes(unused.bytes)}).`;
    reclaimDialog.showModal();
  });
  element("#purge-cancel").addEventListener("click", () => purgeDialog.close());
  element("#reclaim-cancel").addEventListener("click", () =>
    reclaimDialog.close(),
  );
  element("#purge-confirm").addEventListener("click", () => {
    purgeDialog.close();
    void run(async () => {
      const removed = await ports.purgeTrash();
      status.textContent = `${removed} trash item${removed === 1 ? "" : "s"} removed permanently.`;
      await refresh();
    });
  });
  element("#reclaim-confirm").addEventListener("click", () => {
    reclaimDialog.close();
    void run(async () => {
      await ports.prepare();
      const result = await ports.maintenance.reclaimPictures(ports.now());
      status.textContent = `${result.count} unused picture file${result.count === 1 ? "" : "s"} reclaimed (${megabytes(result.bytes)}).`;
      await refresh();
    });
  });
  element("#storage-check").addEventListener("click", () => {
    void run(refresh);
  });
  function renderDurability(
    state: Awaited<ReturnType<StorageDurability["status"]>>,
  ) {
    setLiveText(element("#storage-durability"), durabilityMessage(state));
    element<HTMLButtonElement>("#storage-persist").hidden =
      state !== "best-effort";
  }
  element("#storage-persist").addEventListener("click", () => {
    void run(async () => {
      if (!ports.durability) return;
      try {
        renderDurability(await ports.durability.request());
      } catch (cause) {
        console.warn(
          "Persistent storage request failed",
          cause instanceof Error ? cause.name : "Unknown error",
        );
        element("#storage-durability").textContent =
          "The persistent storage request failed. Check browser permissions and try again. Your book is unchanged.";
      }
    });
  });
  return {
    refresh: () => refresh().catch(report),
    showPressure() {
      pressure.textContent = PRESSURE_TEXT;
    },
  };
}
