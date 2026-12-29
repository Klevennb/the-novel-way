import type { ReadingStore } from "../reader";
import { GENERAL_PRIVACY } from "./personal-reader-markup";
import { mountPersonalReader } from "./personal-reader-view";
import { newSecret } from "./sharing-access";
import {
  READER_NAME_MAX_LENGTH,
  type GeneralOffer,
  type ServiceError,
} from "./sharing-contract";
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
    <p role="alert"></p>
    <button hidden type="button">Check again</button>
  </main>`;
  const form = root.querySelector("form");
  const name = root.querySelector("input");
  const status = root.querySelector("[role=status]");
  const error = root.querySelector("[role=alert]");
  const retry = root.querySelector<HTMLButtonElement>("button[type=button]");
  if (!form || !name || !status || !error || !retry)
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
        "Couldn't reach the sharing service. Check your connection and try again.";
    else error.textContent = problemMessages[code];
  };

  const show = async (offer: GeneralOffer) => {
    const { roundId, state } = offer;
    const saved = await identities.find(roundId);
    if (saved) {
      // The credential may have been saved just before a lost response.
      const reading = service.reading(saved);
      const opened = await reading.open();
      if (opened.ok) {
        if (opened.value.roundId !== roundId || !opened.value.pseudonym)
          return problem("storage");
        return mountPersonalReader(root, reading, store, opened.value);
      }
      if (opened.error !== "no-access") return problem(opened.error);
    }
    if (state !== "open") return problem(`link-${state}`);
    status.textContent = "";
    form.hidden = false;
    form.onsubmit = async (event) => {
      event.preventDefault();
      if (form.hidden) return;
      form.hidden = true;
      status.textContent = "Joining the round…";
      try {
        const credential = await identities.claim(roundId, newSecret());
        const joined = await service.join(credential, name.value.trim());
        if (!joined.ok) return problem(joined.error);
        if (joined.value.roundId !== roundId) return problem("no-access");
        mountPersonalReader(root, service.reading(credential), store);
      } catch {
        problem("storage");
      }
    };
  };

  const check = async () => {
    retry.hidden = true;
    error.textContent = "";
    status.textContent = "Checking the invitation…";
    const offer = await service.inspect();
    if (!offer.ok) return problem(offer.error);
    try {
      await show(offer.value);
    } catch {
      problem("storage");
    }
  };
  retry.onclick = () => void check();
  void check();
}
