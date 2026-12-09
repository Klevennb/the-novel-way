import { startingTemplates } from "./starting-templates";
import { startingBookSchema, type StartingBookInput } from "./onboarding";

export interface OnboardingDraft {
  title: string;
  author: string;
  template: string;
  enabled: boolean;
  target: string;
  start: string;
  end: string;
}
/** Visible wording and element identities, unique per mounted form. */
export interface StartingBookFormCopy {
  idPrefix: string;
  titleLabel: string;
  authorLabel: string;
  submit: string;
  failure: string;
}
export interface StartingBookFormPorts {
  today: string;
  draft?: OnboardingDraft;
  remember(draft: OnboardingDraft): void;
  create(input: StartingBookInput): Promise<void>;
}
const DEFAULT_GOAL_DAYS = 30;

/** The template, metadata and optional goal form shared by every new book. */
export function mountStartingBookForm(
  container: HTMLElement,
  copy: StartingBookFormCopy,
  ports: StartingBookFormPorts,
): void {
  const id = (name: string) => `${copy.idPrefix}-${name}`;
  const form = document.createElement("form");
  form.innerHTML = `<label for="${id("title")}"></label><input id="${id("title")}" required>
    <label for="${id("author")}"></label><input id="${id("author")}">
    <fieldset><legend>Choose a starting template</legend><div data-templates></div></fieldset>
    <label><input data-enable-goal type="checkbox"> Set a writing goal</label>
    <div data-goal hidden><p>A suggested 50,000 words over 30 days. Change these values to suit your book.</p>
    <label for="${id("goal-target")}">Target words</label><input id="${id("goal-target")}" type="number" min="1" step="1">
    <label for="${id("goal-start")}">Start date</label><input id="${id("goal-start")}" type="date">
    <label for="${id("goal-end")}">End date</label><input id="${id("goal-end")}" type="date"></div>
    <p>Without a goal, writing and daily activity tracking still work normally.</p>
    <p data-draft-message aria-live="polite">Unfinished setup is kept in this tab until you create your book.</p>
    <button type="submit"></button><p role="alert"></p>`;
  container.append(form);
  function element<T extends HTMLElement>(selector: string): T {
    const found = form.querySelector<T>(selector);
    if (!found) throw new Error(`Missing setup control: ${selector}`);
    return found;
  }
  element(`label[for="${id("title")}"]`).textContent = copy.titleLabel;
  element(`label[for="${id("author")}"]`).textContent = copy.authorLabel;
  element("button").textContent = copy.submit;
  const title = element<HTMLInputElement>(`#${id("title")}`);
  const author = element<HTMLInputElement>(`#${id("author")}`);
  const enabled = element<HTMLInputElement>("[data-enable-goal]");
  const target = element<HTMLInputElement>(`#${id("goal-target")}`);
  const start = element<HTMLInputElement>(`#${id("goal-start")}`);
  const end = element<HTMLInputElement>(`#${id("goal-end")}`);
  const alert = element<HTMLElement>('[role="alert"]');
  const draft = ports.draft;
  renderTemplates(element("[data-templates]"), id("template"), draft);
  title.value = draft?.title ?? "My book";
  author.value = draft?.author ?? "";
  enabled.checked = draft?.enabled ?? false;
  target.value = draft?.target ?? "50000";
  start.value = draft?.start ?? ports.today;
  end.value = draft?.end ?? goalEnd(ports.today);
  const read = (): OnboardingDraft => ({
    title: title.value,
    author: author.value,
    template: element<HTMLInputElement>("input[type=radio]:checked").value,
    enabled: enabled.checked,
    target: target.value,
    start: start.value,
    end: end.value,
  });
  const updateGoal = () => {
    element("[data-goal]").hidden = !enabled.checked;
    for (const input of [target, start, end]) input.disabled = !enabled.checked;
  };
  updateGoal();
  form.addEventListener("input", () => {
    updateGoal();
    try {
      ports.remember(read());
    } catch {
      element("[data-draft-message]").textContent =
        "Setup could not be kept for reopening. Leave this tab open until your book is created.";
    }
  });
  let submitting = false;
  const setSubmitting = (pending: boolean) => {
    submitting = pending;
    form
      .querySelectorAll<HTMLInputElement | HTMLButtonElement>("input, button")
      .forEach((control) => {
        control.disabled = pending;
      });
    if (!pending) updateGoal();
  };
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (submitting) return;
    const input = parseDraft(read());
    if (!input) {
      alert.textContent =
        "Enter a book title and, if using a goal, a positive whole word target and valid start/end dates with the end on or after the start.";
      return;
    }
    setSubmitting(true);
    alert.textContent = "";
    try {
      await ports.create(input);
    } catch {
      alert.textContent = copy.failure;
    } finally {
      if (form.isConnected) setSubmitting(false);
    }
  });
}

function renderTemplates(
  container: HTMLElement,
  name: string,
  draft: OnboardingDraft | undefined,
): void {
  for (const template of startingTemplates) {
    const label = document.createElement("label");
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = name;
    radio.value = template.id;
    radio.checked = (draft?.template ?? "blank") === template.id;
    label.append(radio, document.createTextNode(template.title));
    const preview = document.createElement("p");
    preview.textContent =
      template.description +
      (template.prompts[0]
        ? ` Example private guidance: ${template.prompts[0]}`
        : "");
    container.append(label, preview);
  }
}

function goalEnd(today: string): string {
  const lastDay = new Date(`${today}T12:00:00Z`);
  lastDay.setUTCDate(lastDay.getUTCDate() + DEFAULT_GOAL_DAYS - 1);
  return lastDay.toISOString().slice(0, 10);
}

function parseDraft(values: OnboardingDraft): StartingBookInput | undefined {
  const input = startingBookSchema.safeParse({
    title: values.title,
    author: values.author,
    template: values.template,
    goal: values.enabled
      ? { target: Number(values.target), start: values.start, end: values.end }
      : null,
  });
  return input.success ? input.data : undefined;
}
