import { manuscriptWords, orderedChapters } from "../book";
import type { RecoveryRecord } from "./backup-model";
import type { CheckpointState } from "./checkpoint-scheduler";
import {
  reasonLabel,
  retentionLabel,
  retentionOf,
  retentionRules,
} from "./restore-points";

export interface RestorePointsViewPorts {
  history(): Promise<RecoveryRecord[]>;
  now(): string;
  /** Preview a whole-book restore through the backup restore dialog. */
  restoreBook(record: RecoveryRecord, history: RecoveryRecord[]): void;
  /** Pin the current saved book, then recover one chapter from `record`. */
  recoverChapter(record: RecoveryRecord, chapterId: string): Promise<void>;
  remove(id: string): Promise<void>;
}
export interface RestorePointsView {
  refresh(): Promise<void>;
  showCheckpoint(state: CheckpointState): void;
}

const plural = (count: number, noun: string) =>
  `${count.toLocaleString("en-US")} ${noun}${count === 1 ? "" : "s"}`;
const SAFE_MESSAGE =
  /^(The saved book|The restore point history|This restore point|This chapter|Take editing|Save or download|A picture file)/;

export function mountRestorePointsView(
  root: HTMLElement,
  ports: RestorePointsViewPorts,
): RestorePointsView {
  root.innerHTML = `<section aria-labelledby="points-title"><h2 id="points-title">Restore points</h2>
    <p class="help">Restore points are earlier states of this book kept in this browser. They are not a backup: keep downloaded full backups outside this browser too.</p>
    <details><summary>How restore points are kept</summary><ul id="points-rules"></ul></details>
    <p id="points-status" aria-live="polite"></p><p id="points-error" role="alert"></p><p id="points-checkpoint" role="alert"></p>
    <ol id="points-list" aria-label="Restore points, newest first"></ol></section>
    <dialog id="recover-dialog" aria-labelledby="recover-title"><h2 id="recover-title">Recover a chapter</h2><p data-point></p>
    <label for="recover-chapter">Chapter to recover</label><select id="recover-chapter"></select>
    <p>The current book is first saved as a pinned restore point. The chapter's text, title, details and notes return as they were in this restore point; notes added since are kept. Today's progress shows the change as a recovery adjustment.</p>
    <button id="recover-cancel" autofocus>Cancel</button><button id="recover-confirm" data-main>Recover chapter</button></dialog>
    <dialog id="remove-dialog" aria-labelledby="remove-title"><h2 id="remove-title">Remove restore point</h2><p data-point></p>
    <p>This permanently removes this copy from this browser. Your current book and any downloaded backups are not changed.</p>
    <button id="remove-cancel" autofocus>Cancel</button><button id="remove-confirm" data-danger>Remove restore point</button></dialog>`;
  function element<T extends HTMLElement>(selector: string): T {
    const found = root.querySelector<T>(selector);
    if (!found) throw new Error(`Restore point control missing: ${selector}`);
    return found;
  }
  element("#points-rules").replaceChildren(
    ...retentionRules.map((rule) =>
      Object.assign(document.createElement("li"), { textContent: rule }),
    ),
  );
  const list = element<HTMLOListElement>("#points-list");
  const status = element<HTMLElement>("#points-status");
  const error = element<HTMLElement>("#points-error");
  const checkpoint = element<HTMLElement>("#points-checkpoint");
  const recoverDialog = element<HTMLDialogElement>("#recover-dialog");
  const removeDialog = element<HTMLDialogElement>("#remove-dialog");
  const chapterSelect = element<HTMLSelectElement>("#recover-chapter");
  let selected: RecoveryRecord | undefined;
  let busy = false;
  const report = (cause: unknown) => {
    console.error(
      "Restore point action failed",
      cause instanceof Error ? cause.name : "Unknown error",
    );
    const detail =
      cause instanceof Error && SAFE_MESSAGE.test(cause.message)
        ? ` ${cause.message}`
        : "";
    error.textContent = `The restore point action could not finish. Your current book is unchanged unless it says otherwise.${detail}`;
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
  const describe = (record: RecoveryRecord) =>
    `${reasonLabel(record.reason)} · ${new Date(record.createdAt).toLocaleString()}`;
  const button = (text: string, label: string, onClick: () => void) => {
    const control = document.createElement("button");
    control.textContent = text;
    control.setAttribute("aria-label", label);
    control.addEventListener("click", () => {
      if (!busy) onClick();
    });
    return control;
  };
  function item(
    record: RecoveryRecord,
    history: RecoveryRecord[],
    retention: string,
  ): HTMLLIElement {
    const { book } = record.saved;
    const name = `${book.title} (${record.createdAt})`;
    const row = document.createElement("li");
    const heading = document.createElement("h3");
    heading.textContent = describe(record);
    const summary = document.createElement("p");
    summary.textContent = `${book.title} · ${plural(orderedChapters(book).length, "chapter")} · ${plural(manuscriptWords(book), "word")}`;
    const kept = document.createElement("p");
    kept.textContent = retention;
    row.append(
      heading,
      summary,
      kept,
      button("Restore whole book", `Restore whole book: ${name}`, () =>
        ports.restoreBook(record, history),
      ),
      button("Recover a chapter", `Recover a chapter: ${name}`, () =>
        openRecover(record),
      ),
      button("Remove", `Remove restore point: ${name}`, () => {
        selected = record;
        element("#remove-dialog [data-point]").textContent = describe(record);
        removeDialog.showModal();
      }),
    );
    return row;
  }
  function openRecover(record: RecoveryRecord) {
    const chapters = orderedChapters(record.saved.book);
    if (!chapters.length) {
      error.textContent = "This restore point has no chapters to recover.";
      return;
    }
    selected = record;
    element("#recover-dialog [data-point]").textContent = describe(record);
    chapterSelect.replaceChildren(
      ...chapters.map((chapter, index) =>
        Object.assign(document.createElement("option"), {
          value: chapter.id,
          textContent: chapter.title.trim() || `Untitled chapter ${index + 1}`,
        }),
      ),
    );
    recoverDialog.showModal();
  }
  async function refresh(): Promise<void> {
    const history = await ports.history();
    const retention = retentionOf(history, ports.now());
    list.replaceChildren(
      ...[...history]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((record) =>
          item(record, history, retentionLabel(retention.get(record.id))),
        ),
    );
    if (!history.length)
      list.append(
        Object.assign(document.createElement("li"), {
          textContent:
            "No restore points yet. One is made automatically while you write.",
        }),
      );
  }
  element("#recover-cancel").addEventListener("click", () =>
    recoverDialog.close(),
  );
  element("#remove-cancel").addEventListener("click", () =>
    removeDialog.close(),
  );
  element("#recover-confirm").addEventListener("click", () => {
    const record = selected;
    const chapterId = chapterSelect.value;
    recoverDialog.close();
    if (!record) return;
    void run(async () => {
      await ports.recoverChapter(record, chapterId);
      status.textContent =
        "Chapter recovered. The book as it was just before is kept as a pinned restore point.";
      await refresh();
    });
  });
  element("#remove-confirm").addEventListener("click", () => {
    const record = selected;
    removeDialog.close();
    if (!record) return;
    void run(async () => {
      await ports.remove(record.id);
      status.textContent = "Restore point removed from this browser.";
      await refresh();
    });
  });
  return {
    refresh: () => refresh().catch(report),
    showCheckpoint(state) {
      if (state.kind === "failed")
        checkpoint.textContent = state.quota
          ? "A restore point could not be saved because browser storage is full. Your writing is saved. Download a full backup, then free space under Storage and cleanup."
          : "A restore point could not be saved. Your writing is saved; another attempt follows as you keep writing.";
      else if (state.kind === "done" && state.result === "full")
        checkpoint.textContent =
          "No new restore point was saved: the history has reached its limit. Remove pinned restore points you no longer need.";
      else if (state.kind === "done") {
        checkpoint.textContent = "";
        // Checkpoints also expire points, so the list may have changed.
        void refresh().catch(report);
      }
    },
  };
}
