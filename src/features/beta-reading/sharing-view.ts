import { RECOVERY_KEY_MAX_BYTES } from "./recovery-key";
import type {
  AccessView,
  KeyDownload,
  Outcome,
  SharingAccess,
  SharingBook,
} from "./sharing-access";
import { problemMessages, sharingMarkup } from "./sharing-markup";

export interface SharingPanelPorts {
  access: SharingAccess;
  /** Offer the recovery key file to the author. */
  download(file: KeyDownload): void;
  /** The book's access was read again, with its rounds when it is shared. */
  changed?(book: SharingBook, view: AccessView | undefined): void;
}
export interface SharingPanel {
  /** Show access for this book; the service is asked again only for another book. */
  show(book: SharingBook): Promise<void>;
  /** Ask the service again, such as after a round changed. */
  reload(): Promise<void>;
}

const messages = {
  acknowledge:
    "Confirm that you understand the service's administrators could read what you share.",
  chooseKey: "Choose the book's recovery key file.",
  activated: "This browser is activated for sharing.",
  enabled: "Sharing is enabled for this book. Download its recovery key now.",
  recovered: "You now control this book's rounds in this browser.",
  downloaded:
    "Recovery key downloaded. Keep it somewhere private: anyone with it can control this book's rounds.",
  newKey:
    "A new recovery key is ready. Earlier keys for this book no longer work.",
  failed:
    "Sharing access couldn't be read in this browser. Your books are not affected. Reload the page to try again.",
} as const;

const plural = (count: number, one: string) =>
  `${count} ${count === 1 ? one : `${one}s`}`;

export function mountSharingPanel(
  root: HTMLElement,
  ports: SharingPanelPorts,
): SharingPanel {
  root.innerHTML = sharingMarkup;
  const find = <T extends HTMLElement>(selector: string): T => {
    const found = root.querySelector<T>(selector);
    if (!found) throw new Error(`Sharing control is missing: ${selector}`);
    return found;
  };
  const status = find<HTMLElement>("#sharing-status");
  const ack = find<HTMLInputElement>("#sharing-ack");
  const code = find<HTMLInputElement>("#sharing-code");
  const keyFile = find<HTMLInputElement>("#sharing-key-file");
  const blocks = [
    "#sharing-checking",
    "#sharing-unavailable",
    "#sharing-ack-field",
    "#sharing-activate",
    "#sharing-enable",
    "#sharing-shared",
    "#sharing-lost",
    "#sharing-recover",
  ].map((selector) => find<HTMLElement>(selector));
  let book: SharingBook | undefined;
  let busy = false;

  const say = (text: string, problem = false) => {
    status.textContent = text;
    status.classList.toggle("is-problem", problem);
  };
  const reveal = (...selectors: string[]) => {
    for (const block of blocks)
      block.hidden = !selectors.includes(`#${block.id}`);
  };

  function renderShared(view: Extract<AccessView, { kind: "ready" }>) {
    if (view.book.kind !== "shared") return;
    const { rounds } = view.book.book;
    find("#sharing-shared-summary").textContent =
      `Sharing is enabled for this book${
        view.book.source === "recovered"
          ? ", restored from its recovery key"
          : ""
      }. ${rounds.length ? `It has ${plural(rounds.length, "beta reading round")}, listed under Your rounds.` : "It has no beta reading rounds yet."}`;
    find("#sharing-key-ready").hidden = !view.book.keyReady;
    find("#sharing-key-missing").hidden =
      view.book.keyReady || view.book.keySaved;
    find("#sharing-key-saved").hidden =
      view.book.keyReady || !view.book.keySaved;
  }

  function render(view: AccessView) {
    if (book) ports.changed?.(book, view);
    root.dataset.access = view.kind === "ready" ? view.book.kind : view.kind;
    if (view.kind === "unavailable") return reveal("#sharing-unavailable");
    if (view.book.kind === "shared") {
      renderShared(view);
      return reveal("#sharing-shared");
    }
    if (view.book.kind === "access-lost")
      return reveal("#sharing-lost", "#sharing-recover");
    if (view.activated) return reveal("#sharing-enable", "#sharing-recover");
    reveal("#sharing-ack-field", "#sharing-activate", "#sharing-recover");
  }

  async function refresh() {
    if (!book) return;
    reveal("#sharing-checking");
    render(await ports.access.view(book));
  }

  async function checked() {
    try {
      await refresh();
    } catch (error) {
      console.error(
        "Sharing access could not be read",
        error instanceof Error ? error.name : "Unknown error",
      );
      if (book) ports.changed?.(book, undefined);
      say(messages.failed, true);
      reveal();
    }
  }

  /** Run one action at a time, then show its outcome and the new state. */
  async function act(
    action: (current: SharingBook) => Promise<Outcome>,
    success: string,
    focus?: string,
    problemFocus?: string,
  ) {
    if (!book || busy) return;
    busy = true;
    root.setAttribute("aria-busy", "true");
    for (const button of root.querySelectorAll("button"))
      button.disabled = true;
    let next: string | undefined;
    try {
      const outcome = await action(book);
      if (outcome.ok) say(success);
      else say(problemMessages[outcome.problem], true);
      await refresh();
      next = outcome.ok ? focus : problemFocus;
    } catch (error) {
      console.error(
        "Sharing access failed",
        error instanceof Error ? error.name : "Unknown error",
      );
      say(messages.failed, true);
    } finally {
      busy = false;
      root.removeAttribute("aria-busy");
      for (const button of root.querySelectorAll("button"))
        button.disabled = false;
    }
    // Only enabled controls take focus, so move it after re-enabling them.
    if (next) root.querySelector<HTMLElement>(next)?.focus();
  }

  /** Online use starts only once the author has read the disclosure. */
  const acknowledged = () => {
    if (find("#sharing-ack-field").hidden || ack.checked) return true;
    say(messages.acknowledge, true);
    ack.focus();
    return false;
  };

  find<HTMLFormElement>("#sharing-activate").addEventListener(
    "submit",
    (event) => {
      event.preventDefault();
      if (!acknowledged()) return;
      void act(
        async () => {
          const outcome = await ports.access.activate(code.value);
          if (outcome.ok) code.value = "";
          return outcome;
        },
        messages.activated,
        "#sharing-enable-button",
        "#sharing-code",
      );
    },
  );
  find<HTMLFormElement>("#sharing-recover").addEventListener(
    "submit",
    (event) => {
      event.preventDefault();
      if (!acknowledged()) return;
      const file = keyFile.files?.[0];
      if (!file) {
        say(messages.chooseKey, true);
        keyFile.focus();
        return;
      }
      void act(
        async (current) => {
          const text =
            file.size > RECOVERY_KEY_MAX_BYTES ? "" : await file.text();
          const outcome = await ports.access.recover(current, text);
          if (outcome.ok) keyFile.value = "";
          return outcome;
        },
        messages.recovered,
        "#sharing-status",
        "#sharing-key-file",
      );
    },
  );
  find("#sharing-enable-button").addEventListener("click", () => {
    void act(
      (current) => ports.access.enable(current),
      messages.enabled,
      "#sharing-download",
    );
  });
  const replace = () =>
    void act(
      (current) => ports.access.replaceKey(current),
      messages.newKey,
      "#sharing-download",
    );
  find("#sharing-new-key").addEventListener("click", replace);
  find("#sharing-replace-key").addEventListener("click", replace);
  find("#sharing-download").addEventListener("click", () => {
    void act(
      async (current) => {
        const file = ports.access.keyDownload(current);
        if (!file) return { ok: false, problem: "no-access" };
        ports.download(file);
        await ports.access.keyDownloaded(current);
        return { ok: true };
      },
      messages.downloaded,
      "#sharing-replace-key",
    );
  });
  find("#sharing-retry").addEventListener("click", () => {
    void act(async () => ({ ok: true }), "");
  });

  return {
    async show(next) {
      const same =
        book?.entryId === next.entryId &&
        book.portableBookId === next.portableBookId;
      book = next;
      if (same) return;
      say("");
      await checked();
    },
    reload: checked,
  };
}
