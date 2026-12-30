import type { WritingSession } from "./writing-session";

const fonts = {
  serif: "Georgia, serif",
  sans: "Arial, sans-serif",
  mono: "Consolas, monospace",
};
export function mountWritingPreferencesView(
  root: HTMLElement,
  session: WritingSession,
  ports: { preferencesChanged(): void; failed(error: unknown): void },
) {
  root.innerHTML = `<details><summary>Writing preferences</summary><p>These settings affect your writing surface only.</p><label>Writing font<select name="font" aria-label="Writing font"><option value="serif">Serif</option><option value="sans">Sans serif</option><option value="mono">Monospace</option></select></label>${[
    ["size", "Writing size (px)", 12, 36, 1],
    ["lineHeight", "Writing line height", 1, 3, 0.1],
    ["margin", "Writing margins (px)", 0, 64, 1],
    ["indentation", "Writing indentation (em)", 0, 4, 0.1],
    ["paragraphSpacing", "Writing paragraph spacing (em)", 0, 3, 0.1],
  ]
    .map(
      ([name, label, min, max, step]) =>
        `<label>${label}<input aria-label="${label}" aria-describedby="preference-message" name="${name}" type="number" min="${min}" max="${max}" step="${step}"></label>`,
    )
    .join("")}<p id="preference-message" role="alert"></p></details>`;
  const message = root.querySelector<HTMLElement>("#preference-message");
  if (!message) throw new Error("Missing writing preference message");
  /** An unfinished number is never saved; the last good setting stays. */
  const unfinished = (input: HTMLInputElement) => {
    input.setAttribute("aria-invalid", "true");
    message.textContent = `${input.getAttribute("aria-label") ?? "This setting"} must be a number from ${input.min} to ${input.max}. Your last setting is kept until then.`;
  };
  const finished = (input: HTMLInputElement) => {
    input.removeAttribute("aria-invalid");
    message.textContent = "";
  };
  root.addEventListener("input", (event) => {
    const target = event.target;
    if (!(
      target instanceof HTMLInputElement || target instanceof HTMLSelectElement
    ))
      return;
    if (
      target instanceof HTMLInputElement &&
      (target.value.trim() === "" || !target.checkValidity())
    ) {
      unfinished(target);
      return;
    }
    if (target instanceof HTMLInputElement) finished(target);
    try {
      const value =
        target.name === "font" ? target.value : Number(target.value);
      session.updateWritingPreferences({
        ...session.state.book.writingPreferences,
        [target.name]: value,
      });
      // The parent schedules a save without rewriting the manuscript.
      ports.preferencesChanged();
    } catch (error) {
      ports.failed(error);
    }
  });
  // Leaving an unfinished field shows the setting that is still in use.
  root.addEventListener("focusout", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    if (target.getAttribute("aria-invalid") !== "true") return;
    finished(target);
    const name =
      target.name as keyof typeof session.state.book.writingPreferences;
    target.value = String(session.state.book.writingPreferences[name]);
  });
  return {
    render() {
      const preferences = session.state.book.writingPreferences;
      for (const input of root.querySelectorAll<
        HTMLInputElement | HTMLSelectElement
      >("input,select")) {
        const name = input.name as keyof typeof preferences;
        // Never overwrite a number while the author is still typing it.
        if (input !== input.ownerDocument.activeElement)
          input.value = String(preferences[name]);
        input.disabled =
          session.state.access !== "editable" || !!session.state.conflict;
      }
      const surface = root.parentElement;
      if (!surface) return;
      surface.style.setProperty("--writing-font", fonts[preferences.font]);
      surface.style.setProperty("--writing-size", `${preferences.size}px`);
      surface.style.setProperty(
        "--writing-line-height",
        String(preferences.lineHeight),
      );
      surface.style.setProperty("--writing-margin", `${preferences.margin}px`);
      surface.style.setProperty(
        "--writing-indent",
        `${preferences.indentation}em`,
      );
      surface.style.setProperty(
        "--writing-paragraph-spacing",
        `${preferences.paragraphSpacing}em`,
      );
    },
  };
}
