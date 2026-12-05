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
export interface OnboardingPorts {
  today: string;
  draft?: OnboardingDraft;
  remember(draft: OnboardingDraft): void;
  create(input: StartingBookInput): Promise<void>;
}
export function mountOnboardingView(root: HTMLElement, ports: OnboardingPorts) {
  root.innerHTML = `<header><p>THE NOVEL WAY</p><h1>Begin your book</h1></header>
    <section><p>Your book lives in this browser on this device. Clearing browser data can remove it. Download full book backups regularly and keep them somewhere safe. There is no online copy.</p>
    <p>Already have a book? Use Choose full backup below to preview and restore a .novelway file.</p>
    <form><label for="book-title">Book title</label><input id="book-title" required value="My book">
    <label for="book-author">Author name (optional)</label><input id="book-author">
    <fieldset><legend>Choose a starting template</legend><div data-templates></div></fieldset>
    <label><input id="enable-goal" type="checkbox"> Set a writing goal</label>
    <div data-goal hidden><p>A suggested 50,000 words over 30 days. Change these values to suit your book.</p>
    <label for="goal-target">Target words</label><input id="goal-target" type="number" min="1" step="1" value="50000">
    <label for="goal-start">Start date</label><input id="goal-start" type="date">
    <label for="goal-end">End date</label><input id="goal-end" type="date"></div>
    <p>Without a goal, writing and daily activity tracking still work normally.</p>
    <p data-draft-message aria-live="polite">Unfinished setup is kept in this tab until you create your book.</p>
    <button type="submit">Create book</button><p role="alert"></p></form></section>`;
  function element<T extends HTMLElement>(selector: string): T {
    const found = root.querySelector<T>(selector);
    if (!found) throw new Error(`Missing onboarding control: ${selector}`);
    return found;
  }
  const title = element<HTMLInputElement>("#book-title");
  const author = element<HTMLInputElement>("#book-author");
  const enabled = element<HTMLInputElement>("#enable-goal");
  const target = element<HTMLInputElement>("#goal-target");
  const start = element<HTMLInputElement>("#goal-start");
  const end = element<HTMLInputElement>("#goal-end");
  const alert = element<HTMLElement>('[role="alert"]');
  const form = element<HTMLFormElement>("form");
  const templates = element<HTMLElement>("[data-templates]");
  for (const template of startingTemplates) {
    const label = document.createElement("label");
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = "template";
    radio.value = template.id;
    radio.checked = (ports.draft?.template ?? "blank") === template.id;
    label.append(radio, document.createTextNode(template.title));
    const preview = document.createElement("p");
    preview.textContent =
      template.description +
      (template.prompts[0]
        ? ` Example private guidance: ${template.prompts[0]}`
        : "");
    templates.append(label, preview);
  }
  const draft = ports.draft;
  title.value = draft?.title ?? "My book";
  author.value = draft?.author ?? "";
  enabled.checked = draft?.enabled ?? false;
  target.value = draft?.target ?? "50000";
  start.value = draft?.start ?? ports.today;
  const lastDay = new Date(`${ports.today}T12:00:00Z`);
  lastDay.setUTCDate(lastDay.getUTCDate() + 29);
  end.value = draft?.end ?? lastDay.toISOString().slice(0, 10);
  const read = (): OnboardingDraft => ({
    title: title.value,
    author: author.value,
    template: element<HTMLInputElement>('input[name="template"]:checked').value,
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
    const values = read();
    const input = startingBookSchema.safeParse({
      title: values.title,
      author: values.author,
      template: values.template,
      goal: values.enabled
        ? {
            target: Number(values.target),
            start: values.start,
            end: values.end,
          }
        : null,
    });
    if (!input.success) {
      alert.textContent =
        "Enter a book title and, if using a goal, a positive whole word target and valid start/end dates with the end on or after the start.";
      return;
    }
    setSubmitting(true);
    alert.textContent = "";
    try {
      await ports.create(input.data);
    } catch {
      alert.textContent =
        "Could not create the book. Your setup is retained here. Check browser storage and try again. If another tab created a book, reload to reopen it; existing writing will be preserved.";
      setSubmitting(false);
    }
  });
}
