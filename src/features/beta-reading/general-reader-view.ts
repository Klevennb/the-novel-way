import type { ReadingStore } from "../reader";
import { requestForm } from "./access-request-view";
import { GeneralAdmission, type Admission } from "./general-admission";
import { GENERAL_PRIVACY } from "./personal-reader-markup";
import { mountPersonalReader } from "./personal-reader-view";
import { READER_NAME_MAX_LENGTH, type ServiceError } from "./sharing-contract";
import { problemMessages } from "./sharing-markup";
import type {
  GeneralInvitationService,
  GeneralReaderStore,
} from "./sharing-ports";

const storageProblem =
  "This browser couldn't remember your reader identity. Allow site storage and reopen the link. No new place was requested.";

/** Inspect first. Only an explicit join can spend a place, even after an interrupted attempt. */
export function mountGeneralReader(
  root: HTMLElement,
  service: GeneralInvitationService,
  identities: GeneralReaderStore,
  store: ReadingStore,
) {
  root.innerHTML = `<main class="welcome general-entry">
    <h1>Beta reading invitation</h1>
    <p>${GENERAL_PRIVACY}</p>
    <p role="status">Checking the invitation…</p>
    <form hidden autocomplete="off">
      <p>Join now to take one place. You'll get a pseudonym. If you add a display name, the author can see it too.</p>
      <label for="general-name">Display name (optional)</label>
      <input id="general-name" maxlength="${READER_NAME_MAX_LENGTH}" />
      <button>Join round</button>
    </form>
    <div id="access-request" hidden></div>
    <p role="alert"></p>
    <button hidden type="button">Check again</button>
  </main>`;
  const form = root.querySelector("form");
  const name = root.querySelector("input");
  const status = root.querySelector("[role=status]");
  const error = root.querySelector("[role=alert]");
  const retry = root.querySelector<HTMLButtonElement>("button[type=button]");
  const application = root.querySelector<HTMLElement>("#access-request");
  if (!form || !name || !status || !error || !retry || !application)
    throw new Error("Missing general invitation controls");

  const problem = (code: ServiceError | "storage") => {
    form.hidden = true;
    status.textContent = "";
    retry.hidden = false;
    if (code === "storage") error.textContent = storageProblem;
    else if (code === "round-closed")
      error.textContent =
        "This round is closed. Reading and withdrawal are no longer available.";
    else if (code === "no-access")
      error.textContent =
        "This general link is invalid. Ask the author for a new link.";
    else if (code === "unavailable")
      error.textContent =
        "Couldn't confirm your access. Check your connection and try again in this browser.";
    else error.textContent = problemMessages[code];
  };

  const admission = new GeneralAdmission(service, identities);
  let editingRound: string | undefined;
  const run = async (operation: Promise<Admission>, message: string) => {
    form.hidden = true;
    application.hidden = true;
    retry.hidden = true;
    error.textContent = "";
    status.textContent = message;
    try {
      const result = await operation;
      if (result.kind === "failed") return problem(result.error);
      if (result.kind === "reader")
        return mountPersonalReader(root, result.reading, store, result.access);
      if (result.kind === "pending" || result.kind === "declined") {
        application.replaceChildren();
        editingRound = undefined;
        status.textContent =
          result.kind === "pending"
            ? "Request pending. The author hasn’t decided yet. Check again or reopen this link in the same browser."
            : "Request declined. The author hasn’t granted access to this round.";
        retry.hidden = result.kind !== "pending";
        if (!retry.hidden) retry.focus();
        return;
      }
      status.textContent = "";
      if (result.kind === "apply") {
        if (editingRound !== result.roundId) {
          requestForm(
            application,
            (details) =>
              void run(
                admission.apply(result.roundId, details),
                "Sending your request…",
              ),
          );
          editingRound = result.roundId;
        }
        application.hidden = false;
        return;
      }
      form.hidden = false;
      form.onsubmit = (event) => {
        event.preventDefault();
        if (!form.hidden)
          void run(
            admission.join(result.roundId, name.value),
            "Joining the round…",
          );
      };
    } catch (cause) {
      console.error(
        "Opening a general invitation failed",
        cause instanceof Error ? cause.name : "Unknown error",
      );
      problem("unavailable");
    }
  };
  const check = () => void run(admission.inspect(), "Checking the invitation…");
  retry.onclick = check;
  check();
}
