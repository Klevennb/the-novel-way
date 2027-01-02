import type { Block, Emphasis, TextRun } from "./document";
import {
  declarations,
  emphasisOf,
  isHidden,
  isListMarker,
  removalsOf,
  type EmphasisState,
  type PasteRemoval,
} from "./paste-style";

/** Content that is not prose: left out with everything inside it. */
const PICTURES = new Set(["img", "picture", "svg", "canvas"]);
const SKIPPED = new Set([
  ...PICTURES,
  "script",
  "style",
  "template",
  "head",
  "title",
  "meta",
  "link",
  "noscript",
  "iframe",
  "object",
  "embed",
  "video",
  "audio",
  "math",
  "input",
  "select",
  "textarea",
  "button",
]);
/** Elements that start and end a block of their own. */
const BLOCKS = new Set([
  ...["p", "div", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "pre"],
  ...["li", "ul", "ol", "dl", "dt", "dd", "center", "address", "caption"],
  ...["table", "thead", "tbody", "tfoot", "tr", "td", "th", "figure"],
  ...["figcaption", "section", "article", "aside", "header", "footer"],
  ...["main", "nav"],
]);
/** Blocks that are a paragraph even when empty, as Word's blank lines are. */
const LEAVES = new Set(["p", "h1", "h2", "h3", "h4", "h5", "h6", "li", "pre"]);
/** Word's quotation styles, italic through the stylesheet Word sends along. */
const WORD_QUOTES = new Set(["MsoQuote", "MsoIntenseQuote"]);
const HEADING_LEVELS: Record<string, 1 | 2 | 3> = { h1: 1, h2: 2, h3: 3 };

/**
 * A line break in the HTML source rather than in the text. Word wraps its
 * markup mid-sentence; a browser shows each such break as one space.
 */
const SOURCE_BREAK = "\uffff";

interface Context extends EmphasisState {
  kind: "paragraph" | "quotation" | "heading";
  level: 1 | 2 | 3;
  /** Inside an element that holds lines of text, not between blocks. */
  inBlock: boolean;
  preserveSpace: boolean;
  /** The block's style italicizes it, so all-italic text is the style. */
  styleItalic: boolean;
}

const hasText = (runs: TextRun[]) =>
  runs.some((run) => /[^\s\u00a0]/.test(run.text.replaceAll(SOURCE_BREAK, "")));

class Builder {
  readonly blocks: Block[] = [];
  readonly removed = new Set<PasteRemoval>();
  private runs: TextRun[] = [];

  text(text: string, context: Context) {
    const value = context.preserveSpace
      ? text
      : text.replace(/[\t ]*[\r\n][\t\r\n ]*/g, SOURCE_BREAK);
    if (value) this.runs.push({ text: value, marks: marksOf(context) });
  }

  lineBreak(context: Context) {
    if (context.inBlock || hasText(this.runs))
      this.runs.push({ text: "\n", marks: marksOf(context) });
    // Between blocks a break is a blank line, as Google Docs sends them.
    else this.emit(context, []);
  }

  sceneBreak() {
    this.blocks.push({ id: crypto.randomUUID(), kind: "scene-break" });
  }

  /** End the current block; whitespace between blocks is not a paragraph. */
  flush(context: Context, keepEmpty: boolean) {
    const runs = this.runs;
    this.runs = [];
    if (hasText(runs)) this.emit(context, finish(runs, context));
    else if (keepEmpty) this.emit(context, []);
  }

  private emit(context: Context, runs: TextRun[]) {
    const id = crypto.randomUUID();
    this.blocks.push(
      context.kind === "heading"
        ? { id, kind: "heading", level: context.level, runs }
        : { id, kind: context.kind, runs },
    );
  }
}

function marksOf(context: Context): Emphasis[] {
  return [
    ...(context.bold ? (["bold"] as const) : []),
    ...(context.italic ? (["italic"] as const) : []),
  ];
}

/** Turn source line breaks into spaces, dropping those at the block's ends. */
function finish(runs: TextRun[], context: Context): TextRun[] {
  for (const run of runs) {
    run.text = run.text.replace(/^\uffff+/, "");
    if (run.text) break;
  }
  for (const run of [...runs].reverse()) {
    run.text = run.text.replace(/\uffff+$/, "");
    if (run.text) break;
  }
  const finished = runs
    .map((run) => ({ ...run, text: run.text.replaceAll(SOURCE_BREAK, " ") }))
    .filter((run) => run.text.length > 0);
  const allItalic = finished.every((run) => run.marks.includes("italic"));
  if (!context.styleItalic || !allItalic) return finished;
  return finished.map((run) => ({
    ...run,
    marks: run.marks.filter((mark) => mark !== "italic"),
  }));
}

function blockContext(element: Element, context: Context): Context {
  const name = element.localName;
  const own = { ...context, inBlock: true };
  if (name === "pre") return { ...own, preserveSpace: true };
  if (name in HEADING_LEVELS)
    return { ...own, kind: "heading", level: HEADING_LEVELS[name] ?? 3 };
  if (name === "blockquote") return { ...own, kind: "quotation" };
  if ([...element.classList].some((name) => WORD_QUOTES.has(name)))
    return { ...own, kind: "quotation", italic: true, styleItalic: true };
  // Smaller headings, list items and table cells take their container's kind.
  return own;
}

function walk(node: Node, context: Context, out: Builder) {
  if (node.nodeType === Node.TEXT_NODE) {
    out.text(node.textContent ?? "", context);
    return;
  }
  if (!(node instanceof Element)) return;
  const name = node.localName;
  const styles = declarations(node);
  const text = /[^\s\u00a0]/.test(node.textContent ?? "");
  if (PICTURES.has(name)) out.removed.add("pictures");
  if (SKIPPED.has(name)) {
    if (!PICTURES.has(name) && text) out.removed.add("other");
    return;
  }
  if (isHidden(styles)) {
    if (text) out.removed.add("hidden-text");
    return;
  }
  if (
    isListMarker(styles) ||
    node.classList.contains("Apple-interchange-newline")
  )
    return;
  if (text)
    for (const removal of removalsOf(node, styles)) out.removed.add(removal);
  const inner = { ...context, ...emphasisOf(node, styles, context) };
  if (name === "br") {
    out.lineBreak(context);
    return;
  }
  if (name === "hr") {
    out.flush(context, false);
    out.sceneBreak();
    return;
  }
  if (!BLOCKS.has(name)) {
    for (const child of node.childNodes) walk(child, inner, out);
    return;
  }
  out.flush(context, false);
  const own = blockContext(node, inner);
  const before = out.blocks.length;
  for (const child of node.childNodes) walk(child, own, out);
  out.flush(own, LEAVES.has(name) && out.blocks.length === before);
}

/**
 * Read pasted HTML as manuscript blocks: paragraphs, headings 1 to 3,
 * quotations, scene breaks, bold and italics. Everything else is left out,
 * its text kept, and named in `removed`.
 */
export function readPastedHtml(body: HTMLElement): {
  blocks: Block[];
  removed: PasteRemoval[];
} {
  const out = new Builder();
  const root: Context = {
    kind: "paragraph",
    level: 3,
    bold: false,
    italic: false,
    inBlock: false,
    preserveSpace: false,
    styleItalic: false,
  };
  for (const child of body.childNodes) walk(child, root, out);
  out.flush(root, false);
  return { blocks: out.blocks, removed: [...out.removed] };
}
