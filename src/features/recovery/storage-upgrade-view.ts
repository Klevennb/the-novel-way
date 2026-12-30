import {
  bookFileName,
  chapterText,
  orderedChapters,
  type SavedWritingBook,
} from "../book";

export interface StorageUpgradeViewPorts {
  raw: unknown;
  saved: SavedWritingBook;
  download(text: string, fileName: string): void;
  /** The current time, for dating the recovery copy's file name. */
  now(): string;
  upgrade(): Promise<void>;
  reopened(): Promise<void>;
}

/** Never starts a migration on mount or retries one automatically. */
export function mountStorageUpgradeView(
  root: HTMLElement,
  ports: StorageUpgradeViewPorts,
): void {
  root.innerHTML = `<h1>Upgrade your stored book</h1>
    <p>The preserved version is open read-only. Download a full backup below before upgrading. Save writing in other tabs and close them first.</p>
    <p>The upgrade verifies a safety copy, stages the converted book and checks its pictures before switching. If interrupted, the original stays available and any staged copy appears under Book backup. Reopening never retries an upgrade automatically.</p>
    <button id="upgrade-recovery">Download original recovery copy</button>
    <button id="upgrade-book">Upgrade saved book</button>
    <p id="upgrade-error" role="alert"></p><section id="preserved-chapters" aria-label="Preserved manuscript"></section>`;
  const recovery = root.querySelector<HTMLButtonElement>("#upgrade-recovery");
  const upgrade = root.querySelector<HTMLButtonElement>("#upgrade-book");
  const error = root.querySelector<HTMLElement>("#upgrade-error");
  const chapters = root.querySelector<HTMLElement>("#preserved-chapters");
  if (!recovery || !upgrade || !error || !chapters)
    throw new Error("Upgrade controls missing");
  for (const chapter of orderedChapters(ports.saved.book)) {
    const details = document.createElement("details");
    const title = document.createElement("summary");
    title.textContent = chapter.title;
    const text = document.createElement("pre");
    text.style.whiteSpace = "pre-wrap";
    text.textContent = chapterText(ports.saved.book, chapter.id);
    details.append(title, text);
    chapters.append(details);
  }
  recovery.addEventListener("click", () =>
    ports.download(
      JSON.stringify(ports.raw, null, 2),
      bookFileName(ports.saved.book, ports.now(), "recovery"),
    ),
  );
  upgrade.addEventListener("click", () => {
    upgrade.disabled = true;
    error.textContent = "";
    void ports
      .upgrade()
      .then(ports.reopened)
      .catch((cause: unknown) => {
        console.error(
          "Stored book upgrade failed",
          cause instanceof Error ? cause.name : "Unknown error",
        );
        error.textContent =
          "The upgrade could not finish. The original book and any safety or staged copies are preserved. Download a recovery copy or full backup, check storage space, then explicitly retry or review staged copies below.";
      })
      .finally(() => {
        upgrade.disabled = false;
      });
  });
}
