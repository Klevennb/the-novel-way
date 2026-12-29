import { enableLinkCopy } from "./invitation-view";
import { newSecret } from "./sharing-access";
import type {
  GeneralChange,
  GeneralSummary,
  SharedRound,
} from "./sharing-contract";
import { problemMessages } from "./sharing-markup";
import type { Answer } from "./sharing-ports";

export interface GeneralLinkPorts {
  general(
    roundId: string,
    change: GeneralChange,
  ): Promise<Answer<GeneralSummary>>;
  changed(): Promise<void>;
}

/** Default group size from the pilot. The author chooses the actual limit. */
const DEFAULT_LIMIT = 20;

export function generalAvailability(link: GeneralSummary) {
  if (link.paused) return "New invitations paused.";
  if (link.admitted >= link.limit)
    return "Full. Raise the limit to admit more readers.";
  return "Open to new readers.";
}

export function showGeneralLink(
  section: HTMLElement,
  round: SharedRound,
  ports: GeneralLinkPorts,
) {
  const previous = round.general;
  const dialog = document.createElement("dialog");
  dialog.className = "round-invitation";
  dialog.setAttribute("aria-labelledby", "general-title");
  dialog.innerHTML = `<h2 id="general-title">General link</h2>
    <p>Round <strong></strong></p>
    <form autocomplete="off">
      <p>Anyone with this link can join immediately until the limit is reached. Personal invitations use no places here.</p>
      <p class="round-field"><label for="general-limit">Reader limit</label>
        <input type="number" id="general-limit" required min="${Math.max(1, previous?.admitted ?? 0)}" value="${previous?.limit ?? DEFAULT_LIMIT}" aria-describedby="general-help"></p>
      <p id="general-help">${previous ? `${previous.admitted} places taken. Pausing or replacing the link keeps existing readers and personal invitations. Replacing it stops new readers from joining through the old link.` : "Each new browser uses one place."}</p>
      <p class="round-actions">
      ${
        previous
          ? `<button value="save">Save limit</button>
        <button value="toggle">${previous.paused ? "Resume invitations" : "Pause invitations"}</button>`
          : ""
      }
      <button value="issue">${previous ? "Replace" : "Create"} general link</button></p>
    </form>
    <div hidden>
      <p>Copy this link now. You won't be able to see it again after closing this window.</p>
      <p class="round-field"><label for="general-url">General link</label>
        <input id="general-url" readonly autocomplete="off" spellcheck="false"></p>
      <button data-copy>Copy link</button>
    </div>
    <p role="status"></p><p role="alert"></p><button data-close>Cancel</button>`;
  const find = <T extends HTMLElement>(selector: string): T => {
    const node = dialog.querySelector<T>(selector);
    if (!node) throw new Error("Missing general link control");
    return node;
  };
  find("strong").textContent = round.name;
  const form = find<HTMLFormElement>("form");
  const limit = find<HTMLInputElement>("#general-limit");
  const link = find<HTMLInputElement>("#general-url");
  const status = find("[role=status]");
  const error = find("[role=alert]");
  const close = find<HTMLButtonElement>("[data-close]");
  enableLinkCopy(find("[data-copy]"), link, status);
  let secret: string | undefined;
  let attempted = false;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (close.disabled || !(event.submitter instanceof HTMLButtonElement))
      return;
    const action = event.submitter.value;
    const paused = previous?.paused ?? false;
    const change: GeneralChange = {
      revision: previous?.revision ?? 0,
      limit: limit.valueAsNumber,
      paused: action === "toggle" ? !paused : paused,
    };
    if (action === "issue") change.credential = secret ??= newSecret();
    attempted = true;
    error.textContent = "";
    for (const control of dialog.querySelectorAll("input,button"))
      control.setAttribute("disabled", "");
    try {
      const answer = await ports.general(round.id, change);
      if (!dialog.open) return;
      if (!answer.ok) {
        error.textContent =
          answer.error === "unavailable"
            ? "Couldn't confirm the change. Try the same action again or close this window to check the current settings."
            : problemMessages[answer.error];
        return;
      }
      if (!change.credential) return dialog.close();
      form.hidden = true;
      find("div").hidden = false;
      link.value = new URL(
        `/beta-reader.html#join=${change.credential}`,
        location.origin,
      ).href;
      status.textContent = generalAvailability(answer.value);
      close.textContent = "Done";
    } catch {
      error.textContent =
        "Couldn't read sharing access. Check this browser's storage and try again.";
    } finally {
      for (const control of dialog.querySelectorAll("input,button"))
        control.removeAttribute("disabled");
      if (link.value) {
        link.focus();
        link.select();
      }
    }
  });
  close.onclick = () => dialog.close();
  dialog.oncancel = (event) => {
    if (close.disabled) event.preventDefault();
  };
  const dismiss = () => dialog.close();
  window.addEventListener("pagehide", dismiss, { once: true });
  dialog.onclose = async () => {
    window.removeEventListener("pagehide", dismiss);
    link.value = "";
    dialog.remove();
    if (attempted) await ports.changed();
    section
      .querySelector<HTMLElement>(
        `[data-round-id="${round.id}"] [data-action=general]`,
      )
      ?.focus();
  };
  section.append(dialog);
  dialog.showModal();
}
