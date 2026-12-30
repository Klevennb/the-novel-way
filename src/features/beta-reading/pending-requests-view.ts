import type { Decision, PendingRequest } from "./access-request-contract";
import type { ServiceError, SharedRound } from "./sharing-contract";
import type { Answer } from "./sharing-ports";
import { problemMessages } from "./sharing-markup";

export interface RequestPorts {
  requests(roundId: string): Promise<Answer<PendingRequest[]>>;
  decide(roundId: string, decision: Decision): Promise<Answer<void>>;
  changed(): Promise<void>;
}

function requestItem(
  request: PendingRequest,
  decide?: (choice: Decision) => void,
) {
  const item = document.createElement("li");
  item.innerHTML = `<h3></h3><p></p><p class="introduction"></p>`;
  const heading = item.querySelector("h3");
  const [date, intro] = item.querySelectorAll("p");
  if (!heading || !date || !intro) throw new Error("Missing request details");
  heading.textContent = request.name;
  heading.id = "applicant-" + request.requestId;
  date.textContent =
    "Requested " + new Date(request.requestedAt).toLocaleString();
  intro.textContent = request.introduction || "No introduction";
  if (!decide) return item;
  item.insertAdjacentHTML(
    "beforeend",
    `<div class="round-actions"><button value="approved">Approve</button><button value="declined">Decline</button></div>`,
  );
  date.id = "requested-" + request.requestId;
  intro.id = "intro-" + request.requestId;
  for (const button of item.querySelectorAll("button")) {
    button.setAttribute(
      "aria-describedby",
      [heading.id, date.id, intro.id].join(" "),
    );
    button.onclick = () =>
      decide({
        requestId: request.requestId,
        decision: button.value === "approved" ? "approved" : "declined",
      });
  }
  return item;
}

function message(error: ServiceError, saving: boolean) {
  if (error === "link-full")
    return "All places are taken. Raise the reader limit in General link before approving this request.";
  if (error === "round-closed")
    return "This round is closed. Reopen it to decide requests.";
  if (error === "request-changed")
    return "Another decision was already saved. Refresh the list to see pending requests.";
  if (error === "unavailable")
    return saving
      ? "Couldn’t confirm the decision. Check your connection and try again, or refresh the list."
      : "Couldn’t load requests. Check your connection and refresh the list.";
  return problemMessages[error];
}

export function showRequests(
  section: HTMLElement,
  round: SharedRound,
  ports: RequestPorts,
) {
  const dialog = document.createElement("dialog");
  const closed = round.state === "closed";
  dialog.className = "round-invitation request-list";
  dialog.setAttribute("aria-labelledby", "requests-title");
  dialog.innerHTML = `<h2 id="requests-title">Access requests</h2>
    <p>Round <strong></strong></p>
    <p>Names are self-reported. ${closed ? "This round is closed. Reopen it to decide requests." : "Approving gives the applicant a reader place in the browser they used to apply. Decisions are final."}</p>
    <p role="status" tabindex="-1"></p><p role="alert"></p>
    <ul></ul><div class="round-actions"><button>Refresh list</button><button>Done</button></div>`;
  const title = dialog.querySelector("strong");
  const list = dialog.querySelector("ul");
  const status = dialog.querySelector<HTMLElement>("[role=status]");
  const error = dialog.querySelector("[role=alert]");
  const [refresh, done] = dialog.querySelectorAll("button");
  if (!title || !list || !status || !error || !refresh || !done)
    throw new Error("Missing access request controls");
  title.textContent = round.name;
  let busy = false;
  const update = async (choice?: Decision) => {
    if (busy) return;
    busy = true;
    error.textContent = "";
    status.textContent = choice ? "Saving decision…" : "Checking requests…";
    for (const button of dialog.querySelectorAll("button"))
      button.disabled = true;
    let saved = false;
    try {
      if (choice) {
        const result = await ports.decide(round.id, choice);
        if (!result.ok) {
          status.textContent = "";
          error.textContent = message(result.error, true);
          return;
        }
        saved = true;
        list.replaceChildren();
      }
      const result = await ports.requests(round.id);
      if (!dialog.open) return;
      status.textContent = saved ? "Decision saved. " : "";
      if (!result.ok) {
        error.textContent = message(result.error, false);
        return;
      }
      list.replaceChildren(
        ...result.value.map((request) =>
          requestItem(
            request,
            closed ? undefined : (action) => void update(action),
          ),
        ),
      );
      status.textContent += result.value.length
        ? closed
          ? "Pending requests"
          : "Waiting for your decision"
        : "No pending requests. Refresh the list to check for new requests.";
    } catch (cause) {
      console.error(
        "Checking access requests failed",
        cause instanceof Error ? cause.name : "Unknown error",
      );
      status.textContent = saved ? "Decision saved." : "";
      error.textContent = message("unavailable", !!choice && !saved);
    } finally {
      busy = false;
      for (const button of dialog.querySelectorAll("button"))
        button.disabled = false;
      if (dialog.open) status.focus();
    }
  };
  refresh.onclick = () => void update();
  done.onclick = () => dialog.close();
  dialog.oncancel = (event) => {
    if (busy) event.preventDefault();
  };
  dialog.onclose = async () => {
    dialog.remove();
    await ports.changed();
    section
      .querySelector<HTMLElement>(
        `[data-round-id="${round.id}"] [data-action=requests]`,
      )
      ?.focus();
  };
  section.append(dialog);
  dialog.showModal();
  void update();
}
