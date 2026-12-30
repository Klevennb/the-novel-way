import {
  applicantSchema,
  INTRODUCTION_MAX_LENGTH,
  type Applicant,
} from "./access-request-contract";
import { READER_NAME_MAX_LENGTH } from "./sharing-contract";

/** The preview and the submission use the same normalized, immutable details. */
export function requestForm(
  container: HTMLElement,
  submit: (details: Applicant) => void,
) {
  container.innerHTML = `<form autocomplete="off">
    <p>This round requires approval. Only the author will see your name and introduction to decide whether to give you access. No place is reserved until approval.</p>
    <label for="applicant-name">Your name (shared with the author)</label>
    <input id="applicant-name" required maxlength="${READER_NAME_MAX_LENGTH}">
    <label for="applicant-intro">Introduction (optional, shared with the author)</label>
    <textarea id="applicant-intro" rows="4" maxlength="${INTRODUCTION_MAX_LENGTH}"></textarea>
    <button>Review request</button>
  </form>
  <section aria-labelledby="request-review" hidden>
    <h2 id="request-review" tabindex="-1">Review your request</h2>
    <p>Only the author of this round will receive the following details to decide whether to let you read. If approved, this will be your display name.</p>
    <dl><dt>Name</dt><dd></dd><dt>Introduction</dt><dd></dd></dl>
    <p>The sharing service records when you apply and remembers this browser using a private credential. Return with the same link in this browser to check the decision. Service administrators could technically read shared material.</p>
    <button type="button" data-send>Send request</button>
    <button type="button" data-edit>Edit request</button>
  </section>`;
  const form = container.querySelector("form");
  const name = container.querySelector("input");
  const introduction = container.querySelector("textarea");
  const preview = container.querySelector("section");
  const [previewName, previewIntroduction] = container.querySelectorAll("dd");
  const edit = container.querySelector<HTMLButtonElement>("[data-edit]");
  const send = container.querySelector<HTMLButtonElement>("[data-send]");
  if (
    !form ||
    !name ||
    !introduction ||
    !preview ||
    !previewName ||
    !previewIntroduction ||
    !edit ||
    !send
  )
    throw new Error("Missing access request controls");

  name.oninput = () => name.setCustomValidity("");
  edit.onclick = () => {
    preview.hidden = true;
    form.hidden = false;
    name.focus();
  };
  form.onsubmit = (event) => {
    event.preventDefault();
    const result = applicantSchema.safeParse({
      name: name.value,
      introduction: introduction.value,
    });
    if (!result.success) {
      name.setCustomValidity("Enter a name to send to the author.");
      name.reportValidity();
      return;
    }
    const details = result.data;
    previewName.textContent = details.name;
    previewIntroduction.textContent = details.introduction || "No introduction";
    form.hidden = true;
    preview.hidden = false;
    preview.querySelector("h2")?.focus();
    send.onclick = () => {
      if (!preview.hidden && !container.hidden) submit(details);
    };
  };
}
