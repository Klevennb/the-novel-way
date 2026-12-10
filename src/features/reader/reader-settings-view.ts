import {
  defaultReadingPreferences,
  readingPreferencesSchema,
  type ReadingPreferences,
} from "./reading-state";

export const readingFonts: Record<ReadingPreferences["font"], string> = {
  serif: 'Georgia, "Noto Serif", serif',
  sans: "system-ui, Arial, sans-serif",
  mono: "Consolas, ui-monospace, monospace",
};
const numeric = [
  ["size", "Text size (px)", 14, 32, 1],
  ["lineHeight", "Line spacing", 1.2, 2.4, 0.1],
  ["measure", "Line length (em)", 20, 48, 1],
  ["paragraphSpacing", "Paragraph spacing (em)", 0, 2, 0.1],
] as const;

/** Apply reading typography as custom properties; text is never touched. */
export function applyReadingPreferences(
  target: HTMLElement,
  preferences: ReadingPreferences,
): void {
  target.style.setProperty("--reading-font", readingFonts[preferences.font]);
  // Unitless, so the stylesheet can scale it with the browser's text size.
  target.style.setProperty("--reading-size", String(preferences.size));
  target.style.setProperty(
    "--reading-line-height",
    String(preferences.lineHeight),
  );
  target.style.setProperty("--reading-measure", `${preferences.measure}em`);
  target.style.setProperty(
    "--reading-paragraph-spacing",
    `${preferences.paragraphSpacing}em`,
  );
}

export interface ReaderSettingsPorts {
  current(): ReadingPreferences;
  change(preferences: ReadingPreferences): void;
}

/** A modal dialog of reading settings, opened from `opener`. */
export function mountReaderSettings(
  dialog: HTMLDialogElement,
  opener: HTMLButtonElement,
  ports: ReaderSettingsPorts,
) {
  dialog.setAttribute("aria-labelledby", "reading-settings-title");
  dialog.innerHTML = `<form method="dialog"><h2 id="reading-settings-title">Reading settings</h2><p>These settings change how chapters look here. Your writing, print layout and manuscript text are not changed.</p><label>Font<select name="font"><option value="serif">Serif</option><option value="sans">Sans serif</option><option value="mono">Monospace</option></select></label>${numeric
    .map(
      ([name, label, min, max, step]) =>
        `<label>${label}<input name="${name}" type="number" inputmode="decimal" min="${min}" max="${max}" step="${step}" required></label>`,
    )
    .join(
      "",
    )}<p class="reader-settings-error" role="alert"></p><div class="reader-dialog-actions"><button type="button" data-reset>Reset to defaults</button><button value="close">Done</button></div></form>`;
  const form = dialog.querySelector("form");
  const error = dialog.querySelector<HTMLElement>(".reader-settings-error");
  if (!form || !error) throw new Error("Reading settings are missing.");
  const fields = () =>
    form.querySelectorAll<HTMLInputElement | HTMLSelectElement>("input,select");
  const show = (preferences: ReadingPreferences) => {
    for (const field of fields())
      field.value = String(preferences[field.name as keyof ReadingPreferences]);
    error.textContent = "";
  };
  form.addEventListener("input", () => {
    const values = Object.fromEntries(
      [...fields()].map((field) => [
        field.name,
        field.name === "font" ? field.value : Number(field.value),
      ]),
    );
    const parsed = readingPreferencesSchema.safeParse(values);
    if (!parsed.success || [...fields()].some((field) => field.value === "")) {
      error.textContent =
        "Enter a value within the allowed range. The last valid settings are still in use.";
      return;
    }
    error.textContent = "";
    ports.change(parsed.data);
  });
  dialog.querySelector("[data-reset]")?.addEventListener("click", () => {
    show(defaultReadingPreferences);
    ports.change({ ...defaultReadingPreferences });
  });
  dialog.addEventListener("close", () => opener.focus());
  opener.addEventListener("click", () => {
    show(ports.current());
    dialog.showModal();
  });
}
