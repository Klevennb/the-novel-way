import type { Block, Emphasis, ManuscriptDocument, TextRun } from "./document";
import { documentSchema } from "./validation";

export function plainTextPaste(text: string): ManuscriptDocument {
  return {
    version: 1,
    blocks: text
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .map((line) => ({
        id: crypto.randomUUID(),
        kind: "paragraph",
        runs: line ? [{ text: line, marks: [] }] : [],
      })),
  };
}

/** Admit semantic HTML only. Unsupported input is never partially inserted. */
export function validatePaste(
  html: string,
  text: string,
):
  | { kind: "supported"; document: ManuscriptDocument }
  | { kind: "unsupported"; text: string } {
  if (!html) return { kind: "supported", document: plainTextPaste(text) };
  const source = new DOMParser().parseFromString(html, "text/html");
  const allowed = new Set([
    "P",
    "DIV",
    "H1",
    "H2",
    "H3",
    "BLOCKQUOTE",
    "STRONG",
    "B",
    "EM",
    "I",
    "BR",
    "HR",
    "SPAN",
  ]);
  const elements = [...source.body.querySelectorAll("*")];
  if (
    elements.some(
      (element) =>
        !allowed.has(element.tagName) ||
        [...element.attributes].some(
          (attribute) =>
            !["class", "id", "data-block-id"].includes(attribute.name),
        ),
    )
  )
    return { kind: "unsupported", text };
  const blocks: Block[] = [];
  let pending: TextRun[] = [];
  const flush = () => {
    if (pending.length)
      blocks.push({
        id: crypto.randomUUID(),
        kind: "paragraph",
        runs: pending,
      });
    pending = [];
  };
  const runs = (node: Node, marks: Emphasis[] = []): TextRun[] => {
    if (node.nodeType === Node.TEXT_NODE)
      return node.textContent ? [{ text: node.textContent, marks }] : [];
    if (!(node instanceof Element)) return [];
    if (node.tagName === "BR") return [{ text: "\n", marks }];
    const mark: Emphasis | undefined = ["STRONG", "B"].includes(node.tagName)
      ? "bold"
      : ["EM", "I"].includes(node.tagName)
        ? "italic"
        : undefined;
    const next = mark && !marks.includes(mark) ? [...marks, mark] : marks;
    return [...node.childNodes].flatMap((child) => runs(child, next));
  };
  for (const node of source.body.childNodes) {
    if (
      node instanceof Element &&
      ["P", "DIV", "H1", "H2", "H3", "BLOCKQUOTE", "HR"].includes(node.tagName)
    ) {
      flush();
      // Nested block structures require an explicit plain-text decision.
      if (node.querySelector("p,div,h1,h2,h3,blockquote,hr"))
        return { kind: "unsupported", text };
      const id = crypto.randomUUID();
      if (node.tagName === "HR") blocks.push({ id, kind: "scene-break" });
      else if (/^H[123]$/.test(node.tagName)) {
        const level = node.tagName === "H1" ? 1 : node.tagName === "H2" ? 2 : 3;
        blocks.push({ id, kind: "heading", level, runs: runs(node) });
      } else
        blocks.push({
          id,
          kind: node.tagName === "BLOCKQUOTE" ? "quotation" : "paragraph",
          runs: runs(node),
        });
    } else if (node.nodeType !== Node.TEXT_NODE || node.textContent?.trim())
      pending.push(...runs(node));
  }
  flush();
  if (!blocks.length && text) return { kind: "unsupported", text };
  return {
    kind: "supported",
    document: documentSchema.parse({ version: 1, blocks }),
  };
}
