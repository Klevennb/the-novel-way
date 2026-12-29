import { newSecret } from "./sharing-access";
import {
  READER_NAME_MAX_LENGTH,
  type Invitation,
  type SharedRound,
} from "./sharing-contract";
import type { Answer } from "./sharing-ports";
import { problemMessages } from "./sharing-markup";

export const LINK_WARNING =
  "Anyone with this link can read private conversations, submit feedback and withdraw it as the named reader. Keep the link private.";

export interface InvitationPorts {
  invite(roundId: string, invitation: Invitation): Promise<Answer<void>>;
  changed(): Promise<void>;
}

export function enableLinkCopy(
  button: HTMLElement,
  link: HTMLInputElement,
  status: HTMLElement,
) {
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(link.value);
      status.textContent = "Link copied.";
    } catch {
      link.focus();
      link.select();
      status.textContent =
        "Copy the selected link using your browser's Copy command.";
    }
  });
}

/** The link exists only in this dialog. A retry reuses the original secret. */
export function showInvitation(
  section: HTMLElement,
  round: SharedRound,
  ports: InvitationPorts,
) {
  const dialog = document.createElement("dialog");
  dialog.className = "round-invitation";
  dialog.setAttribute("aria-labelledby", "invite-title");
  dialog.innerHTML = `<h2 id="invite-title">Invite a reader</h2>
    <p>Round <strong></strong></p>
    <p id="invite-warning">${LINK_WARNING}</p>
    <form autocomplete="off">
      <p class="round-field"><label for="reader-name">Reader name</label>
      <input id="reader-name" maxlength="${READER_NAME_MAX_LENGTH}" aria-describedby="invite-warning" /></p>
      <p role="alert"></p>
      <button type="submit">Create personal link</button>
    </form>
    <div hidden>
      <p id="invite-ready"></p>
      <p class="round-field"><label for="personal-link">Personal link</label>
      <input id="personal-link" readonly autocomplete="off" spellcheck="false" /></p>
      <button type="button" data-copy>Copy link</button>
      <p role="status"></p>
    </div>
    <p><button type="button" data-close>Cancel</button></p>`;
  const find = <T extends HTMLElement>(selector: string): T => {
    const element = dialog.querySelector<T>(selector);
    if (!element) throw new Error("Invitation control is missing.");
    return element;
  };
  find("strong").textContent = round.name;
  const form = find<HTMLFormElement>("form");
  const name = find<HTMLInputElement>("#reader-name");
  const submit = find<HTMLButtonElement>("button[type=submit]");
  const close = find<HTMLButtonElement>("[data-close]");
  const link = find<HTMLInputElement>("#personal-link");
  const alert = find("[role=alert]");
  let pending: Invitation | undefined;

  function reveal(invitation: Invitation) {
    form.hidden = true;
    find("div").hidden = false;
    find("#invite-ready").textContent =
      `Send this link privately to ${invitation.name}. Copy it now. You won't be able to see it again after closing this window.`;
    link.value = new URL(
      `/beta-reader.html#${invitation.credential}`,
      location.origin,
    ).href;
    close.textContent = "Done";
    link.focus();
    link.select();
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    const label = name.value.trim();
    if (!label) {
      alert.textContent = "Enter a name for the reader.";
      return name.focus();
    }
    if (pending?.name !== label)
      pending = {
        name: label,
        readerId: crypto.randomUUID(),
        credential: newSecret(),
      };
    submit.disabled = name.disabled = close.disabled = true;
    alert.textContent = "";
    try {
      const answer = await ports.invite(round.id, pending);
      if (!dialog.open) return;
      if (answer.ok) reveal(pending);
      else
        alert.textContent =
          answer.error === "unavailable"
            ? "Couldn't confirm the invitation. Keep this window open and try again with the same name."
            : problemMessages[answer.error];
    } catch {
      alert.textContent =
        "Couldn't confirm this invitation. Check your sharing access and try again.";
    } finally {
      submit.disabled = name.disabled = close.disabled = false;
    }
  });

  enableLinkCopy(find("[data-copy]"), link, find("[role=status]"));
  const dismiss = () => dialog.close();
  dialog.addEventListener("cancel", (event) => {
    if (submit.disabled) event.preventDefault();
  });
  close.addEventListener("click", dismiss);
  window.addEventListener("pagehide", dismiss, { once: true });
  dialog.addEventListener("close", async () => {
    window.removeEventListener("pagehide", dismiss);
    link.value = "";
    dialog.remove();
    if (!pending) return;
    await ports.changed();
    section
      .querySelector<HTMLElement>(
        `[data-round-id="${round.id}"] [data-action=invite]`,
      )
      ?.focus();
  });
  section.append(dialog);
  dialog.showModal();
}
