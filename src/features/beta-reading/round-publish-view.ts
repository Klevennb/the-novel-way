import { chapterLabel } from "../reader";
import { roundSummary, type PreparedRound } from "./prepared-round";
import {
  roundMessages,
  summaryMessage,
  unavailableMessage,
} from "./round-markup";
import { planUpload, type PictureFiles, type UploadPlan } from "./round-upload";
import type { SharedRound } from "./sharing-contract";
import type { Answer } from "./sharing-ports";
import { problemMessages } from "./sharing-markup";
import type { PublishProgress, PublishRequest } from "./sharing-rounds";
import { closingDescription, deadlineField } from "./round-deadline-field";
import { deadlineReached } from "./round-deadline";

export interface PublishPorts {
  pictures: PictureFiles;
  /** The copy the draft gives from the latest loaded book, if it has chapters. */
  prepared(): PreparedRound | undefined;
  /** Reload the book, so the final check sees its latest state. */
  reload(): Promise<void>;
  /** Check the draft's name and chapters, showing any problem; true when usable. */
  draftReady(): boolean;
  publish(
    request: PublishRequest,
    progress: PublishProgress,
  ): Promise<Answer<SharedRound>>;
  /** The round is published; the page starts a fresh draft. */
  published(round: SharedRound): Promise<void>;
}
export interface PublishView {
  /** Offer publishing only when this browser controls the book's rounds. */
  enable(enabled: boolean): void;
  /** The author edited the draft, so any confirmation no longer applies. */
  draftChanged(): void;
}

/** The copy the author confirmed, with the round ID every retry reuses. */
interface Confirmed {
  key: string;
  round: PreparedRound;
  plan: UploadPlan;
  roundId: string;
  closesAt: string | null;
}

const messages = {
  stale:
    "Your book changed after you reviewed this copy, so nothing was uploaded. Check the updated copy below, then publish it.",
  tooLarge:
    "A chapter or picture in this selection is larger than the sharing service accepts. Split the chapter or choose fewer chapters.",
  failed:
    "Publishing couldn't continue. Nothing is visible to readers. Reload the page to try again.",
  incomplete:
    " Readers can't see any of this round until every part has arrived.",
  deadlinePassed:
    "The closing date passed before the round was published, so nothing was uploaded. Choose a later date, then review the round again.",
} as const;

const copyKey = (round: PreparedRound) => JSON.stringify(round);

/**
 * Review the exact copy, readers and permissions, then upload and publish
 * it. Only the copy shown in the confirmation is ever sent: if the book
 * changed meanwhile, the author confirms the new copy first.
 */
export function mountRoundPublishing(
  form: HTMLElement,
  ports: PublishPorts,
): PublishView {
  const find = <T extends HTMLElement>(selector: string): T => {
    const found = form.querySelector<T>(selector);
    if (!found) throw new Error(`Publishing control is missing: ${selector}`);
    return found;
  };
  const review = find<HTMLButtonElement>("#round-review");
  const panel = find<HTMLElement>("#round-confirm");
  const status = find<HTMLElement>("#round-publish-status");
  const publishButton = find<HTMLButtonElement>("#round-publish-button");
  const back = find<HTMLButtonElement>("#round-confirm-back");
  const closesInput = find<HTMLInputElement>("#round-closes");
  const closes = deadlineField(
    closesInput,
    find("#round-closes-help"),
    find("#round-closes-error"),
  );
  let confirmed: Confirmed | undefined;
  let busy = false;

  const say = (text: string, problem = false) => {
    status.textContent = text;
    status.classList.toggle("is-problem", problem);
  };
  const setBusy = (next: boolean) => {
    busy = next;
    panel.setAttribute("aria-busy", String(next));
    for (const control of [review, publishButton, back])
      control.disabled = next;
  };

  function showConfirmation(round: PreparedRound, closesAt: string | null) {
    find("#round-confirm-name").textContent = round.name;
    find("#round-confirm-closes").textContent = closingDescription(closesAt);
    find("#round-confirm-copy").textContent = summaryMessage(
      roundSummary(round),
    );
    find("#round-confirm-chapters").replaceChildren(
      ...round.chapters.map((chapter) => {
        const item = document.createElement("li");
        item.textContent = chapterLabel(chapter.title, chapter.position);
        return item;
      }),
    );
    panel.hidden = false;
  }

  /** Plan the copy for confirmation, or explain why it can't be shared. */
  async function confirm(round: PreparedRound): Promise<boolean> {
    const deadline = closes.read();
    if (!deadline.ok) {
      closesInput.focus();
      return false;
    }
    const planned = await planUpload(round, ports.pictures);
    if (planned.kind === "pictures-unavailable") {
      say(unavailableMessage(planned.count), true);
      return false;
    }
    if (planned.kind === "too-large") {
      say(messages.tooLarge, true);
      return false;
    }
    confirmed = {
      key: copyKey(round),
      round,
      plan: planned.plan,
      roundId: crypto.randomUUID(),
      closesAt: deadline.closesAt,
    };
    showConfirmation(round, deadline.closesAt);
    return true;
  }

  async function startReview() {
    if (busy) return;
    say("");
    const round = ports.prepared();
    if (!ports.draftReady() || !round) return;
    if (!round.chapters.length) {
      say(roundMessages.noSelection, true);
      status.focus();
      return;
    }
    setBusy(true);
    try {
      if (await confirm(round))
        find<HTMLElement>("#round-confirm-title").focus();
      else if (document.activeElement !== closesInput) status.focus();
    } finally {
      setBusy(false);
    }
  }

  function deadlinePassed() {
    confirmed = undefined;
    panel.hidden = true;
    closes.problem("Choose a closing date in the future.");
    say(messages.deadlinePassed, true);
  }

  async function publish(current: Confirmed) {
    if (deadlineReached(current.closesAt, new Date().toISOString()))
      return deadlinePassed();
    await ports.reload();
    const latest = ports.prepared();
    if (!latest || copyKey(latest) !== current.key) {
      confirmed = undefined;
      panel.hidden = true;
      if (!latest || !ports.draftReady()) return say(messages.stale, true);
      if (await confirm(latest)) say(messages.stale, true);
      return;
    }
    const answer = await ports.publish(
      {
        roundId: current.roundId,
        name: current.round.name,
        plan: current.plan,
        closesAt: current.closesAt,
      },
      (sent, total) =>
        say(`Uploading the copy: ${sent} of ${total} parts sent.`),
    );
    if (!answer.ok && answer.error === "deadline-passed")
      return deadlinePassed();
    if (!answer.ok) {
      // A clash or a taken name needs a new round; anything else is retried as is.
      if (
        answer.error === "round-exists" ||
        answer.error === "round-name-taken"
      )
        confirmed = undefined;
      say(`${problemMessages[answer.error]}${messages.incomplete}`, true);
      return;
    }
    confirmed = undefined;
    panel.hidden = true;
    say("");
    closes.clear();
    await ports.published(answer.value);
  }

  review.addEventListener("click", () => {
    void startReview();
  });
  publishButton.addEventListener("click", () => {
    if (busy || !confirmed) return;
    const current = confirmed;
    setBusy(true);
    say("Checking your book…");
    void publish(current)
      .catch((error: unknown) => {
        console.error(
          "Publishing a round failed",
          error instanceof Error ? error.name : "Unknown error",
        );
        say(messages.failed, true);
      })
      .finally(() => {
        setBusy(false);
        if (!panel.hidden) status.focus();
      });
  });
  closesInput.addEventListener("input", () => {
    closes.problem(undefined);
    if (busy || !confirmed) return;
    confirmed = undefined;
    panel.hidden = true;
    say("");
  });
  back.addEventListener("click", () => {
    confirmed = undefined;
    panel.hidden = true;
    say("");
    review.focus();
  });

  return {
    enable(enabled) {
      review.hidden = !enabled;
      find("#round-closes-field").hidden = !enabled;
      if (enabled) return;
      confirmed = undefined;
      panel.hidden = true;
    },
    draftChanged() {
      if (busy || !confirmed) return;
      confirmed = undefined;
      panel.hidden = true;
      say("");
    },
  };
}
