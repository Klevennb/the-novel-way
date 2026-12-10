import {
  growthLabel,
  signedWords,
  type DailyGrowth,
  type ProgressSummary,
} from "./progress-summary";

export function progressTable(
  caption: string,
  headers: string[],
  rows: string[][],
): HTMLTableElement {
  const table = document.createElement("table");
  const title = table.createCaption();
  title.textContent = caption;
  const head = table.createTHead().insertRow();
  for (const label of headers) {
    const cell = document.createElement("th");
    cell.scope = "col";
    cell.textContent = label;
    head.append(cell);
  }
  const body = table.createTBody();
  for (const values of rows) {
    const row = body.insertRow();
    for (const [index, value] of values.entries()) {
      const cell = document.createElement(index === 0 ? "th" : "td");
      if (cell instanceof HTMLTableCellElement && index === 0)
        cell.scope = "row";
      cell.textContent = value;
      row.append(cell);
    }
  }
  return table;
}

export function growthChart(days: DailyGrowth[]): HTMLElement {
  const shown = days.slice(-30);
  const figure = document.createElement("figure");
  const caption = document.createElement("figcaption");
  caption.textContent =
    "Daily net growth: latest 30 dates with recorded activity. Negative growth extends left of zero. The Daily growth table gives all dates and exact values.";
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", `0 0 640 ${shown.length * 28 + 24}`);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", caption.textContent);
  const node = (
    kind: string,
    attributes: Record<string, string>,
    text?: string,
  ) => {
    const item = document.createElementNS(svg.namespaceURI, kind);
    for (const [name, value] of Object.entries(attributes))
      item.setAttribute(name, value);
    if (text !== undefined) item.textContent = text;
    svg.append(item);
  };
  const max = Math.max(1, ...shown.map((day) => Math.abs(day.net)));
  node("line", {
    x1: "350",
    x2: "350",
    y1: "0",
    y2: String(shown.length * 28),
    class: "growth-zero",
  });
  node(
    "text",
    { x: "350", y: String(shown.length * 28 + 18), "text-anchor": "middle" },
    "0",
  );
  for (const [index, day] of shown.entries()) {
    const width = (Math.abs(day.net) / max) * 170;
    const y = index * 28;
    node("text", { x: "0", y: String(y + 15) }, day.date);
    node("rect", {
      x: String(day.net < 0 ? 350 - width : 350),
      y: String(y + 2),
      width: String(width),
      height: "16",
      class: day.net < 0 ? "growth-negative" : "growth-positive",
    });
    node(
      "text",
      { x: "630", y: String(y + 15), "text-anchor": "end" },
      signedWords(day.net),
    );
  }
  figure.append(caption, svg);
  return figure;
}

export function renderProgressTables(
  root: HTMLElement,
  summary: ProgressSummary,
): void {
  root.replaceChildren();
  const tables = [
    progressTable(
      "Chapter progress",
      ["Chapter", "Words", "Status", "Word target"],
      summary.chapters.map((chapter) => [
        chapter.title,
        chapter.words.toLocaleString("en-US"),
        chapter.status,
        chapter.target?.toLocaleString("en-US") ?? "Not set",
      ]),
    ),
    progressTable(
      "Daily growth",
      [
        "Date",
        "Text changes (net)",
        "Structural adjustments",
        "Net manuscript growth",
      ],
      summary.daily.map((day) => [
        day.date,
        signedWords(day.writing),
        signedWords(day.adjustments),
        signedWords(day.net),
      ]),
    ),
    progressTable(
      "Chapter activity by date",
      ["Date", "Chapter at the time", "Activity", "Net change"],
      summary.history.map((row) => [
        row.date,
        row.title.trim() || "Untitled chapter",
        growthLabel(row.kind),
        signedWords(row.net),
      ]),
    ),
  ];
  for (const table of tables) {
    const wrapper = document.createElement("div");
    wrapper.className = "progress-table";
    wrapper.tabIndex = 0;
    wrapper.setAttribute("role", "region");
    wrapper.setAttribute(
      "aria-label",
      table.caption?.textContent ?? "Progress table",
    );
    wrapper.append(table);
    root.append(wrapper);
  }
}
