import {
  defaultPrintLayout,
  copyPrintLayout,
  printFontLabels,
  printLayoutSchema,
  trimSizes,
  type PrintLayout,
} from "./print-layout";

type NumericField = Exclude<
  keyof PrintLayout,
  "trim" | "font" | "pictureWidths" | "frontMatter"
>;
const numeric: readonly [NumericField, string, number, number, number][] = [
  ["fontSize", "Text size (pt)", 9, 14, 0.5],
  ["lineHeight", "Line spacing", 1, 2, 0.05],
  ["marginVertical", "Top and bottom margins (in)", 0.5, 1.5, 0.05],
  ["marginHorizontal", "Side margins (in)", 0.5, 1.5, 0.05],
  ["indent", "First-line indent (em)", 0, 3, 0.1],
  ["paragraphSpacing", "Space between paragraphs (em)", 0, 2, 0.1],
];
const pictureFields = [
  ["small", "Small pictures (% of text width)"],
  ["medium", "Medium pictures (% of text width)"],
] as const;

const frontMatterFields = [
  ["titlePage", "Title page", "The book title on a page of its own."],
  [
    "contents",
    "Contents",
    "Every chapter title with the page it starts on, linked to the chapter.",
  ],
] as const;
const frontMatterGroup = `<fieldset class="print-front-matter"><legend>Front matter</legend>${frontMatterFields
  .map(
    ([name, label, hint]) =>
      `<div class="print-check"><label for="print-${name}"><input id="print-${name}" name="${name}" type="checkbox" aria-describedby="print-${name}-hint">${label}</label><p id="print-${name}-hint" class="print-hint">${hint}</p></div>`,
  )
  .join(
    "",
  )}<p class="print-hint">Front matter is made from the book and chapter titles. Page numbers count it, but the title page shows none.</p></fieldset>`;

const options = (entries: [string, string][]) =>
  entries
    .map(([value, label]) => `<option value="${value}">${label}</option>`)
    .join("");
const field = (name: string, label: string, control: string) =>
  `<div class="print-field"><label for="print-${name}">${label}</label>${control}</div>`;
const select = (name: string, label: string, choices: [string, string][]) =>
  field(
    name,
    label,
    `<select id="print-${name}" name="${name}">${options(choices)}</select>`,
  );
const numberInput = (
  name: string,
  label: string,
  min: number,
  max: number,
  step: number,
) =>
  field(
    name,
    label,
    `<input id="print-${name}" name="${name}" type="number" inputmode="decimal" min="${min}" max="${max}" step="${step}" required>`,
  );

export interface PrintLayoutViewPorts {
  current(): PrintLayout;
  change(layout: PrintLayout): void;
}

/**
 * The print layout form. Each valid change is passed on at once; an invalid
 * or incomplete value is refused with an explanation, and the last valid
 * layout stays in use.
 */
export function mountPrintLayoutView(
  root: HTMLElement,
  ports: PrintLayoutViewPorts,
): { show(layout: PrintLayout): void } {
  root.innerHTML = `<h2 id="layout-title">Print layout</h2><p>These settings change only the PDF. Your manuscript text, writing settings and reading settings stay as they are.</p><form aria-labelledby="layout-title">${frontMatterGroup}${select(
    "trim",
    "Page size",
    Object.entries(trimSizes).map(([id, size]) => [id, size.label]),
  )}${select("font", "Font", Object.entries(printFontLabels))}${numeric
    .map((item) => numberInput(...item))
    .join("")}${pictureFields
    .map(([name, label]) => numberInput(name, label, 20, 100, 1))
    .join(
      "",
    )}<p class="print-hint">Full-width pictures use the whole text width. Pictures keep their shape and always fit on the page.</p><p class="print-layout-error" role="alert"></p><button type="button" data-reset>Use the recommended layout</button></form>`;
  const form = root.querySelector("form");
  const error = root.querySelector<HTMLElement>(".print-layout-error");
  if (!form || !error) throw new Error("Print layout controls are missing.");
  const control = (name: string) => {
    const element = form.elements.namedItem(name);
    if (!(
      element instanceof HTMLInputElement ||
      element instanceof HTMLSelectElement
    ))
      throw new Error(`Print layout control is missing: ${name}`);
    return element;
  };
  const checkbox = (name: string) => {
    const element = control(name);
    if (!(element instanceof HTMLInputElement))
      throw new Error(`Print layout control is missing: ${name}`);
    return element;
  };
  const show = (layout: PrintLayout) => {
    for (const [name] of frontMatterFields)
      checkbox(name).checked = layout.frontMatter[name];
    control("trim").value = layout.trim;
    control("font").value = layout.font;
    for (const [name] of numeric) control(name).value = String(layout[name]);
    for (const [name] of pictureFields)
      control(name).value = String(layout.pictureWidths[name]);
    error.textContent = "";
  };
  const read = (): unknown => {
    const all = [
      ...form.querySelectorAll<HTMLInputElement>("input:not([type=checkbox])"),
    ];
    if (all.some((input) => input.value.trim() === "")) return undefined;
    return {
      trim: control("trim").value,
      font: control("font").value,
      ...Object.fromEntries(
        numeric.map(([name]) => [name, Number(control(name).value)]),
      ),
      pictureWidths: Object.fromEntries(
        pictureFields.map(([name]) => [name, Number(control(name).value)]),
      ),
      frontMatter: Object.fromEntries(
        frontMatterFields.map(([name]) => [name, checkbox(name).checked]),
      ),
    };
  };
  form.addEventListener("input", () => {
    const parsed = printLayoutSchema.safeParse(read());
    if (!parsed.success) {
      const message = parsed.error?.issues.find(
        (issue) => issue.code === "custom",
      )?.message;
      error.textContent = `${message ?? "Enter a value within the allowed range."} The last valid layout is still in use.`;
      return;
    }
    error.textContent = "";
    ports.change(parsed.data);
  });
  form.addEventListener("submit", (event) => event.preventDefault());
  // The recommended layout concerns the pages' look; front matter is a
  // separate choice and is kept.
  form.querySelector("[data-reset]")?.addEventListener("click", () => {
    const layout = {
      ...copyPrintLayout(defaultPrintLayout),
      frontMatter: { ...ports.current().frontMatter },
    };
    show(layout);
    ports.change(layout);
  });
  show(ports.current());
  return { show };
}
