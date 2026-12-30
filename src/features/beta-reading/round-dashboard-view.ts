import { showInvitation, type InvitationPorts } from "./invitation-view";
import { showRequests, type RequestPorts } from "./pending-requests-view";
import {
  generalAvailability,
  showGeneralLink,
  type GeneralLinkPorts,
} from "./general-link-view";
import { closingDescription } from "./round-deadline-field";
import { showSchedule, type SchedulePorts } from "./round-schedule-view";
import type { SharedRound } from "./sharing-contract";
import type { Answer } from "./sharing-ports";
import { problemMessages } from "./sharing-markup";

export interface DashboardPorts
  extends InvitationPorts, SchedulePorts, GeneralLinkPorts, RequestPorts {
  close(roundId: string): Promise<Answer<SharedRound>>;
  discard(roundId: string): Promise<Answer<void>>;
  /** Show the round's copy as the service holds it. */
  view(round: SharedRound): void;
}
export interface DashboardView {
  /** List the rounds; undefined hides the dashboard. */
  render(rounds: readonly SharedRound[] | undefined): void;
  say(text: string, problem?: boolean): void;
  /** Return focus to a round's control, such as after leaving its copy. */
  focusRound(roundId: string): void;
}

const dates = new Intl.DateTimeFormat("en", { dateStyle: "medium" });
const numbers = new Intl.NumberFormat("en");
const plural = (count: number, one: string) =>
  `${numbers.format(count)} ${count === 1 ? one : `${one}s`}`;
const day = (iso: string | null) => (iso ? dates.format(new Date(iso)) : "");

const STATE_LABELS: Record<SharedRound["state"], string> = {
  open: "Open",
  closed: "Closed",
  uploading: "Upload not finished",
  discarding: "Being discarded",
};

const ACTION_FAILED =
  "Sharing access couldn't be read in this browser, so nothing was changed. Your books are not affected. Reload the page to try again.";

const CLOSE_WARNING =
  "Closing ends all reader access to this round, including readers withdrawing feedback they sent. You keep this round's online record and can still view its copy. Your book and your other rounds don't change.";

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text = "",
  className = "",
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}
function button(text: string, action: string) {
  const node = element("button", text);
  node.type = "button";
  node.dataset.action = action;
  return node;
}

function details(round: SharedRound): string[] {
  const copy = [
    plural(round.chapters, "chapter"),
    plural(round.words, "word"),
    round.pictures ? plural(round.pictures, "picture") : "",
  ].filter(Boolean);
  if (round.state === "uploading" || round.state === "discarding")
    return [
      `Started ${day(round.createdAt)}: ${copy.join(", ")}.`,
      "This upload didn't finish, so readers can't see any of it. Discard it, then publish the round again.",
    ];
  const published = `Version 1, published ${day(round.publishedAt)}: ${copy.join(", ")}.`;
  const reopened = round.reopenedAt
    ? [`Reopened ${day(round.reopenedAt)}.`]
    : [];
  const pending =
    round.general?.approval || round.pendingRequests
      ? [`${plural(round.pendingRequests ?? 0, "pending request")}.`]
      : [];
  if (round.state === "closed")
    return [
      published,
      ...reopened,
      `Closed ${round.closedAt === round.closesAt ? "at its closing date, " : ""}${day(round.closedAt)}. Readers have no access; you keep this record and can reopen it.`,
      ...pending,
    ];
  const audience = round.readers
    ? `${plural(round.readers, "reader")} invited`
    : "none invited yet";
  const link = round.general;
  return [
    published,
    ...reopened,
    `Closes: ${closingDescription(round.closesAt)}`,
    `Readers: ${audience}. Feedback is private, and PDFs are disabled.`,
    ...(link
      ? [
          `General link · ${link.admitted} of ${link.limit} places taken. ${generalAvailability(link)}`,
        ]
      : []),
    ...pending,
  ];
}

function roundItem(round: SharedRound): HTMLLIElement {
  const item = element("li", "", "round-item");
  item.dataset.roundId = round.id;
  item.dataset.state = round.state;
  const headingId = `round-item-${round.id}`;
  const heading = element("h3", round.name);
  heading.id = headingId;
  const state = element("p", STATE_LABELS[round.state], "round-item-state");
  item.append(
    heading,
    state,
    ...details(round).map((text) => element("p", text)),
  );
  const actions = element("p", "", "round-item-actions");
  if (round.state === "open" || round.state === "closed")
    actions.append(button("View published copy", "view"));
  if (round.general) actions.append(button("Access requests…", "requests"));
  if (round.state === "open")
    actions.append(
      button("Invite reader…", "invite"),
      button("General link…", "general"),
      button("Change closing date…", "schedule"),
      button("Close round…", "ask-close"),
    );
  if (round.state === "closed")
    actions.append(button("Reopen round…", "schedule"));
  if (round.state === "uploading" || round.state === "discarding")
    actions.append(button("Discard unfinished upload", "discard"));
  for (const control of actions.querySelectorAll("button"))
    control.setAttribute("aria-describedby", headingId);
  item.append(actions);
  if (round.state === "open") {
    const confirm = element("div", "", "round-close-confirm");
    confirm.hidden = true;
    confirm.setAttribute("role", "group");
    confirm.setAttribute("aria-label", `Close ${round.name}`);
    const warning = element("p", CLOSE_WARNING);
    warning.tabIndex = -1;
    confirm.append(warning, element("p", "", "round-actions"));
    confirm.lastElementChild?.append(
      button("Close round", "close"),
      button("Keep it open", "keep"),
    );
    item.append(confirm);
  }
  return item;
}

/** The book's rounds, each with its state, version, audience and actions. */
export function mountRoundDashboard(
  section: HTMLElement,
  ports: DashboardPorts,
): DashboardView {
  const find = <T extends HTMLElement>(selector: string): T => {
    const found = section.querySelector<T>(selector);
    if (!found) throw new Error(`Round control is missing: ${selector}`);
    return found;
  };
  const list = find<HTMLUListElement>("#round-list");
  const status = find<HTMLElement>("#round-dashboard-status");
  let rounds: readonly SharedRound[] = [];
  let busy = false;

  const say = (text: string, problem = false) => {
    status.textContent = text;
    status.classList.toggle("is-problem", problem);
  };
  const itemFor = (roundId: string) =>
    list.querySelector<HTMLElement>(`[data-round-id="${CSS.escape(roundId)}"]`);

  async function act(action: () => Promise<Answer<unknown>>, success: string) {
    if (busy) return;
    busy = true;
    section.setAttribute("aria-busy", "true");
    for (const control of list.querySelectorAll("button"))
      control.disabled = true;
    try {
      const answer = await action();
      await ports.changed();
      if (answer.ok) say(success);
      else say(problemMessages[answer.error], true);
    } catch (error) {
      console.error(
        "A round action failed",
        error instanceof Error ? error.name : "Unknown error",
      );
      say(ACTION_FAILED, true);
    } finally {
      busy = false;
      section.removeAttribute("aria-busy");
      for (const control of list.querySelectorAll("button"))
        control.disabled = false;
    }
    status.focus();
  }

  list.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLButtonElement)) return;
    const item = target.closest<HTMLElement>(".round-item");
    const round = rounds.find((entry) => entry.id === item?.dataset.roundId);
    if (!item || !round) return;
    const confirm = item.querySelector<HTMLElement>(".round-close-confirm");
    switch (target.dataset.action) {
      case "invite":
        return showInvitation(section, round, ports);
      case "general":
        return showGeneralLink(section, round, ports);
      case "requests":
        return showRequests(section, round, ports);
      case "schedule":
        return showSchedule(section, round, ports, (text, problem) => {
          say(text, problem);
          status.focus();
        });
      case "view":
        return ports.view(round);
      case "ask-close":
        if (!confirm) return;
        confirm.hidden = false;
        return confirm.querySelector<HTMLElement>("p")?.focus();
      case "keep":
        if (confirm) confirm.hidden = true;
        return item
          .querySelector<HTMLElement>('[data-action="ask-close"]')
          ?.focus();
      case "close":
        return void act(
          () => ports.close(round.id),
          `“${round.name}” is closed. Readers no longer have any access to it.`,
        );
      case "discard":
        return void act(
          () => ports.discard(round.id),
          `The unfinished upload of “${round.name}” was discarded.`,
        );
    }
  });

  return {
    render(next) {
      section.querySelector("dialog")?.close();
      section.hidden = !next;
      rounds = next ?? [];
      find("#round-dashboard-empty").hidden = rounds.length > 0;
      list.replaceChildren(...rounds.map(roundItem));
      list.hidden = !rounds.length;
    },
    say,
    focusRound(roundId) {
      itemFor(roundId)?.querySelector<HTMLElement>("button")?.focus();
    },
  };
}
