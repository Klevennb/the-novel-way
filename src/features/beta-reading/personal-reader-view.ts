import { ReadingSession, type ReadingStore } from "../reader";
import { mountPersonalChapter } from "./personal-chapter-view";
import {
  personalReaderMarkup,
  readerControls,
  showPrivacy,
} from "./personal-reader-markup";
import { verifiedChapter, verifiedPart } from "./published-copy";
import { servicePictures } from "./service-pictures";
import type { ReaderAccess, ServiceError } from "./sharing-contract";
import type { PersonalReadingService } from "./sharing-ports";

/** setTimeout's longest delay; a later deadline is rechecked on the way. */
const MAX_TIMER_MS = 2_147_483_647;
/** If this device's clock runs ahead of the service's, ask again after this. */
const DEADLINE_RECHECK_MS = 60_000;

export const readingKey = ({
  readerId,
  roundId,
  version,
}: Pick<ReaderAccess, "readerId" | "roundId" | "version">) =>
  `beta-reading:${readerId}:${roundId}:${version}`;

/** Access checks and part requests belong to one connection. Late replies
 * from an earlier connection must never reopen a closed round. */
export function mountPersonalReader(
  root: HTMLElement,
  service: PersonalReadingService,
  store: ReadingStore,
  initial?: ReaderAccess,
) {
  root.innerHTML = personalReaderMarkup;
  const find = readerControls(root);
  const lifetime = new AbortController();
  const { signal } = lifetime;
  const start = find<HTMLButtonElement>("#start");
  const retry = find<HTMLButtonElement>("#retry");
  const status = find(".connection span");
  const privacy = find<HTMLDialogElement>("#reader-privacy");
  const welcome = find(".welcome");
  let access: ReaderAccess | undefined;
  let session: ReadingSession | undefined;
  let chapter: ReturnType<typeof mountPersonalChapter> | undefined;
  let pictures: ReturnType<typeof servicePictures> | undefined;
  let connection = 0;
  let ready = false;
  let incompletePictures = false;
  let deadlineTimer: ReturnType<typeof setTimeout> | undefined;

  /** At the deadline, ask the service, whose clock decides, again. */
  function watchDeadline(closesAt: string | null) {
    clearTimeout(deadlineTimer);
    if (!closesAt) return;
    const wait = Date.parse(closesAt) - Date.now();
    deadlineTimer = setTimeout(
      () => void check(),
      wait > 0 ? Math.min(wait, MAX_TIMER_MS) : DEADLINE_RECHECK_MS,
    );
  }

  function lock(message: string, offerRetry = false) {
    ready = false;
    chapter?.disable(true);
    start.disabled = true;
    status.textContent = message;
    retry.hidden = !offerRetry;
  }
  function unlock() {
    ready = true;
    chapter?.disable(false);
    start.disabled = false;
    status.textContent = "";
    retry.hidden = true;
  }
  function interrupted() {
    connection++;
    lock(
      chapter?.currentIndex !== undefined
        ? "Connection lost. You can keep reading this chapter. Reconnect to open more."
        : "Unable to reach the sharing service. Check your connection and try again.",
      true,
    );
  }
  function refused(error: ServiceError) {
    if (error === "unavailable") return interrupted();
    connection++;
    clearTimeout(deadlineTimer);
    lifetime.abort();
    pictures?.dispose();
    session?.dispose();
    for (const dialog of root.querySelectorAll("dialog")) dialog.close();
    const message = document.createElement("main");
    message.className = "welcome";
    message.setAttribute("role", "alert");
    message.textContent =
      error === "round-closed"
        ? "This round is closed. You can no longer read it or withdraw feedback."
        : "This personal link is invalid or no longer available. Ask the author for a new link.";
    root.replaceChildren(message);
  }

  function beginReading() {
    if (welcome.hidden) return;
    welcome.hidden = true;
    privacy.querySelector("form")?.before(find(".disclosure"));
    for (const selector of [
      "#contents",
      "#settings",
      "#privacy",
      "#reader-chapter",
    ])
      find(selector).hidden = false;
  }

  async function open(index: number) {
    const entry = access?.manifest.chapters[index];
    if (!ready || !access || !entry || !chapter) return;
    const at = connection;
    lock("Opening chapter…");
    const manifest = access.manifest;
    const allowed = new Set(manifest.pictures.map((item) => item.assetId));
    const loaded = await verifiedChapter(
      await service.part(entry.sha256),
      entry,
      allowed,
    );
    if (at !== connection) return;
    if (!loaded.ok) return refused(loaded.error);
    pictures?.dispose();
    // The offline event can arrive before a pending picture request fails.
    // Only a complete render on this connection clears the retry flag.
    incompletePictures = true;
    pictures = servicePictures(manifest, async (hash) => {
      const part = await verifiedPart(await service.part(hash), hash);
      if (at !== connection) return { ok: false, error: "unavailable" };
      if (!part.ok) refused(part.error);
      return part;
    });
    beginReading();
    await chapter.show(loaded.value, index, pictures);
    if (at !== connection) return;
    incompletePictures = false;
    unlock();
  }

  async function check(known?: ReaderAccess) {
    const at = ++connection;
    lock("Checking your invitation…");
    const answer = known
      ? { ok: true as const, value: known }
      : await service.open();
    if (at !== connection) return;
    if (!answer.ok) return refused(answer.error);
    const key = readingKey(answer.value);
    if (session && session.bookId !== key) return refused("no-access");
    if (!session) {
      const local = await ReadingSession.open(store, key);
      if (at !== connection) return local.dispose();
      session = local;
      access = answer.value;
      chapter = mountPersonalChapter(
        root,
        access.manifest,
        session,
        (index) => void open(index),
        signal,
      );
      find("h1").textContent = access.manifest.title || "Untitled book";
      find(".round-name").textContent =
        `${access.roundName} · Version ${access.version}`;
      welcome.hidden = false;
      if (session.position) start.textContent = "Continue reading";
    }
    showPrivacy(root, answer.value);
    watchDeadline(answer.value.closesAt);
    unlock();
    if (incompletePictures && chapter?.currentIndex !== undefined)
      await open(chapter.currentIndex);
  }

  start.onclick = () => {
    const index = access?.manifest.chapters.findIndex(
      (item) => item.id === session?.position?.chapterId,
    );
    void open(Math.max(0, index ?? 0));
  };
  find("#privacy").onclick = () => privacy.showModal();
  retry.onclick = () => void check();
  window.addEventListener("offline", interrupted, { signal });
  window.addEventListener("online", () => void check(), { signal });
  window.addEventListener(
    "pageshow",
    (event) => {
      if (event.persisted) void check();
    },
    { signal },
  );
  void check(initial);
}
