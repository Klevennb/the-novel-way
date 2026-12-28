import { openWritingBook } from "../book";
import type { PictureDisplay } from "../reader";
import {
  roundNameProblem,
  roundSource,
  selectRound,
  ROUND_NAME_MAX_LENGTH,
  type RoundDraft,
  type RoundSource,
} from "./prepared-round";
import { roundMarkup, roundMessages } from "./round-markup";
import { mountRoundPreview } from "./round-preview-view";
import { WHOLE_MANUSCRIPT } from "./round-selection";
import { mountRoundSelection } from "./round-selection-view";
import { mountRoundSharing, type RoundSharing } from "./round-sharing-view";
import type { PictureFiles } from "./round-upload";
import type { SharingRounds } from "./sharing-rounds";
import {
  mountSharingPanel,
  type SharingPanel,
  type SharingPanelPorts,
} from "./sharing-view";

export interface BetaReadingPorts {
  /** The selected library entry's stored book, unvalidated; null when none. */
  load(): Promise<unknown>;
  pictures: PictureDisplay;
  /** Leave the workflow. The draft was never stored, so it is discarded. */
  cancel(): void;
  /** Present only when the app has a sharing service; otherwise nothing is sent. */
  sharing?: SharingPanelPorts & {
    /** The selected library entry's ID, or null when none is selected. */
    entryId(): Promise<string | null>;
    rounds: SharingRounds;
    /** The selected pictures' files, read only when the author publishes. */
    pictureFiles: PictureFiles;
  };
}
export interface BetaReadingView {
  /** Reload the book, keeping the draft's name and chapter choices. */
  refresh(): Promise<void>;
}

const NAME_TAKEN =
  "Another round of this book already has this name. Choose a different name so you can tell them apart.";

/**
 * Prepare and preview a beta reading round, and, once this browser controls
 * the book's rounds, publish and manage them. The book is only loaded: this
 * view never claims editing control or saves, and sends nothing until the
 * author confirms.
 */
export function mountBetaReadingView(
  root: HTMLElement,
  ports: BetaReadingPorts,
): BetaReadingView {
  root.innerHTML = roundMarkup;
  const find = <T extends HTMLElement>(selector: string): T => {
    const found = root.querySelector<T>(selector);
    if (!found) throw new Error(`Beta reading control is missing: ${selector}`);
    return found;
  };
  const message = find<HTMLElement>("#round-message");
  const workflow = find<HTMLElement>("#round-workflow");
  const name = find<HTMLInputElement>("#round-name");
  const nameError = find<HTMLElement>("#round-name-error");
  name.maxLength = ROUND_NAME_MAX_LENGTH;
  let draft: RoundDraft = { name: "", selection: WHOLE_MANUSCRIPT };
  let source: RoundSource | undefined;
  let loading: Promise<void> | undefined;

  const preview = mountRoundPreview(find("#round-preview"), ports.pictures);
  const sharingRoot = find<HTMLElement>("#sharing-access");
  let rounds: RoundSharing | undefined;
  let panel: SharingPanel | undefined;
  if (ports.sharing) {
    const sharingPorts = ports.sharing;
    rounds = mountRoundSharing(root, {
      rounds: sharingPorts.rounds,
      pictures: sharingPorts.pictureFiles,
      prepared: () => (source ? selectRound(source, draft) : undefined),
      reload: () => refresh(),
      draftReady: () => {
        showNameProblem();
        if (name.getAttribute("aria-invalid") !== "true") return true;
        name.focus();
        return false;
      },
      refreshAccess: () => panel?.reload() ?? Promise.resolve(),
      published: () => {
        name.value = "";
        draft = { ...draft, name: "" };
      },
    });
    const shown = rounds;
    panel = mountSharingPanel(sharingRoot, {
      ...sharingPorts,
      changed: (book, view) => shown.access(book, view),
    });
  }
  const sharing = ports.sharing &&
    panel && { entryId: ports.sharing.entryId, panel };
  find<HTMLElement>(".round-local").hidden = !!sharing;
  const selection = mountRoundSelection(find("#round-selection"), {
    change: (next) => {
      draft = { ...draft, selection: next };
      rounds?.draftChanged();
      update();
    },
  });

  function update() {
    if (!source) return;
    selection.render(source.chapters, draft.selection);
    preview.show(selectRound(source, draft));
  }

  const showNameProblem = () => {
    const problem =
      roundNameProblem(name.value) ??
      (rounds?.nameTaken(name.value) ? NAME_TAKEN : undefined);
    nameError.textContent = problem ?? "";
    nameError.hidden = !problem;
    name.setAttribute("aria-invalid", String(!!problem));
  };
  name.addEventListener("input", () => {
    draft = { ...draft, name: name.value };
    rounds?.draftChanged();
    if (!nameError.hidden) showNameProblem();
  });
  name.addEventListener("blur", showNameProblem);

  function showMessage(title: string, body: string, kind: "write" | "retry") {
    source = undefined;
    root.dataset.state = "message";
    workflow.hidden = true;
    message.hidden = false;
    find<HTMLElement>("#round-message h2").textContent = title;
    find<HTMLElement>("#round-message p").textContent = body;
    find<HTMLAnchorElement>("#round-message a").hidden = kind !== "write";
    find<HTMLButtonElement>("#round-retry").hidden = kind !== "retry";
  }

  async function load() {
    const opened = openWritingBook(await ports.load());
    if (opened.kind === "empty")
      return showMessage(
        roundMessages.noBookTitle,
        roundMessages.noBook,
        "write",
      );
    if (opened.kind === "recovery")
      return showMessage(
        roundMessages.recoveryTitle,
        roundMessages.recovery,
        "write",
      );
    const next = roundSource(opened.saved.book);
    if (!next.chapters.length)
      return showMessage(
        roundMessages.emptyTitle,
        roundMessages.empty,
        "write",
      );
    find<HTMLElement>(".round-book-title").textContent =
      next.title.trim() || "Untitled book";
    source = next;
    preview.forgetPictures();
    root.dataset.state = "ready";
    message.hidden = true;
    workflow.hidden = false;
    update();
    if (sharing) await showSharing(sharing, opened.saved.book.id, next.title);
  }

  async function showSharing(
    { entryId, panel }: NonNullable<typeof sharing>,
    portableBookId: string,
    title: string,
  ) {
    const entry = await entryId();
    sharingRoot.hidden = !entry;
    if (entry)
      await panel.show({
        entryId: entry,
        portableBookId,
        title: title.trim() || "Untitled book",
      });
  }

  const attempt = async () => {
    try {
      await load();
    } catch (error) {
      console.error(
        "Beta reading could not open the book",
        error instanceof Error ? error.name : "Unknown error",
      );
      showMessage(roundMessages.failedTitle, roundMessages.failed, "retry");
    }
  };
  // Change notifications may overlap; load one at a time.
  const refresh = (): Promise<void> =>
    (loading ??= attempt().finally(() => {
      loading = undefined;
    }));

  find<HTMLButtonElement>("#round-retry").addEventListener("click", () => {
    void refresh();
  });
  find<HTMLButtonElement>("#round-cancel").addEventListener("click", () => {
    ports.cancel();
  });
  find<HTMLFormElement>("#round-form").addEventListener("submit", (event) => {
    event.preventDefault();
  });
  root.dataset.state = "loading";
  void refresh();
  return { refresh };
}
