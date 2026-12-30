import type { PreparedRound } from "./prepared-round";
import { mountPublishedCopy } from "./published-copy-view";
import { mountRoundDashboard } from "./round-dashboard-view";
import { mountRoundPublishing } from "./round-publish-view";
import type { PictureFiles } from "./round-upload";
import { roundNameKey, type SharedRound } from "./sharing-contract";
import type { AccessView, SharingBook } from "./sharing-access";
import type { SharingRounds } from "./sharing-rounds";

export interface RoundSharingPorts {
  rounds: SharingRounds;
  pictures: PictureFiles;
  /** The copy the draft gives from the latest loaded book. */
  prepared(): PreparedRound | undefined;
  /** Reload the book so a final check sees its latest state. */
  reload(): Promise<void>;
  /** Check the draft's name, showing any problem; true when usable. */
  draftReady(): boolean;
  /** Read the book's access and rounds from the service again. */
  refreshAccess(): Promise<void>;
  /** A round was published from the draft; start the next one fresh. */
  published(round: SharedRound): void;
}
export interface RoundSharing {
  /** Show the book's rounds when this browser controls them; hide them otherwise. */
  access(book: SharingBook, view: AccessView | undefined): void;
  /** The author edited the draft, so any confirmation no longer applies. */
  draftChanged(): void;
  /** Whether another published round of this book already has the name. */
  nameTaken(name: string): boolean;
}

const noAccess = { ok: false, error: "no-access" } as const;

/** The Beta Reading dashboard's rounds: publishing, viewing and closing them. */
export function mountRoundSharing(
  root: HTMLElement,
  ports: RoundSharingPorts,
): RoundSharing {
  const find = <T extends HTMLElement>(selector: string): T => {
    const found = root.querySelector<T>(selector);
    if (!found) throw new Error(`Round control is missing: ${selector}`);
    return found;
  };
  let book: SharingBook | undefined;
  let rounds: readonly SharedRound[] | undefined;
  const withBook = async <T>(
    action: (current: SharingBook) => Promise<T>,
  ): Promise<T | typeof noAccess> => (book ? action(book) : noAccess);

  const dashboard = mountRoundDashboard(find("#round-dashboard"), {
    requests: (id) => withBook((current) => ports.rounds.requests(current, id)),
    decide: (id, choice) =>
      withBook((current) => ports.rounds.decide(current, id, choice)),
    general: (id, change) =>
      withBook((current) => ports.rounds.general(current, id, change)),
    invite: (id, invitation) =>
      withBook((current) => ports.rounds.invite(current, id, invitation)),
    close: (id) => withBook((current) => ports.rounds.close(current, id)),
    changeDeadline: (id, change) =>
      withBook((current) => ports.rounds.changeDeadline(current, id, change)),
    reopen: (id, request) =>
      withBook((current) => ports.rounds.reopen(current, id, request)),
    discard: (id) => withBook((current) => ports.rounds.discard(current, id)),
    view: (round) => void viewer.show(round),
    changed: ports.refreshAccess,
  });
  const viewer = mountPublishedCopy(
    find("#published-copy"),
    find("#round-preview"),
    {
      copy: (id) => withBook((current) => ports.rounds.copy(current, id)),
      picture: (id, sha256) =>
        withBook((current) => ports.rounds.picture(current, id, sha256)),
      closed: (round) => dashboard.focusRound(round.id),
    },
  );
  const publishing = mountRoundPublishing(find("#round-form"), {
    pictures: ports.pictures,
    prepared: ports.prepared,
    reload: ports.reload,
    draftReady: ports.draftReady,
    publish: (request, progress) =>
      withBook((current) => ports.rounds.publish(current, request, progress)),
    async published(round) {
      ports.published(round);
      await ports.refreshAccess();
      dashboard.say(
        `“${round.name}” is published. Its copy no longer changes when you edit your book. Nobody can read it until you invite readers.`,
      );
      find<HTMLElement>("#round-dashboard-status").focus();
    },
  });

  return {
    access(next, view) {
      book = next;
      rounds =
        view?.kind === "ready" && view.book.kind === "shared"
          ? view.book.book.rounds
          : undefined;
      dashboard.render(rounds);
      publishing.enable(!!rounds);
      if (!rounds) viewer.hide();
    },
    draftChanged: () => publishing.draftChanged(),
    nameTaken(name) {
      const key = roundNameKey(name);
      return !!rounds?.some(
        (round) =>
          (round.state === "open" || round.state === "closed") &&
          roundNameKey(round.name) === key,
      );
    },
  };
}
