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
        `<label>${label}<input aria-label="${label}" name="${name}" type="number" min="${min}" max="${max}" step="${step}"></label>`,
    )
    .join("")}</details>`;
  root.addEventListener("input", (event) => {
    const target = event.target;
    if (!(
      target instanceof HTMLInputElement || target instanceof HTMLSelectElement
    ))
      return;
    if (target instanceof HTMLInputElement && !target.checkValidity()) {
      target.reportValidity();
      return;
    }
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
  return {
    render() {
      const preferences = session.state.book.writingPreferences;
      for (const input of root.querySelectorAll<
        HTMLInputElement | HTMLSelectElement
      >("input,select")) {
        const name = input.name as keyof typeof preferences;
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
