import type { Node } from "prosemirror-model";
import {
  isFootnote,
  isMarker,
  type DocumentVersion,
  type InlineRun,
  type ManuscriptDocument,
} from "./document";
import { documentSchema } from "./validation";
import { editorSchema } from "./editor-schema";

function inlineNode(run: InlineRun): Node {
  if (isFootnote(run))
    return editorSchema.node("footnote", { id: run.id, body: run.body });
  if (isMarker(run))
    return editorSchema.node("footnote", {
      id: run.id,
      citationId: run.citationId,
    });
  return editorSchema.text(
    run.text,
    run.marks.map((mark) => editorSchema.mark(mark)),
  );
}

/** `notes` is the adapter-owned anchor attribute, never canonical content. */
export function toEditor(
  document: ManuscriptDocument,
  notes: readonly unknown[] = [],
): Node {
  const blocks = document.blocks.map((block) => {
    if ("runs" in block) {
      return editorSchema.node(
        block.kind,
        { id: block.id, ...("level" in block ? { level: block.level } : {}) },
        block.runs.map(inlineNode),
      );
    }
    const { kind, ...attrs } = block;
    return editorSchema.node(kind, attrs);
  });
  return editorSchema.node("doc", { notes }, blocks);
}

/**
 * Canonical fields of an atom block. A picture's unused source attribute is
 * null in the editor and absent from canonical content.
 */
export function atomBlock(node: Node): Record<string, unknown> {
  const block: Record<string, unknown> = { kind: node.type.name };
  for (const [key, value] of Object.entries(node.attrs))
    if (!(
      node.type.name === "picture" &&
      (key === "assetId" || key === "omitted") &&
      value === null
    ))
      block[key] = value;
  return block;
}

function inlineRun(node: Node): unknown {
  if (node.type.name !== "footnote")
    return {
      text: node.text,
      marks: node.marks.map((mark) => mark.type.name),
    };
  const { id, body, citationId } = node.attrs;
  return citationId === null
    ? { kind: "footnote", id, body }
    : { kind: "citation", id, citationId };
}

/** The oldest document version for the editor's markers. */
function versionOf(document: Node): DocumentVersion {
  let version: DocumentVersion = 1;
  document.descendants((node) => {
    if (node.type.name !== "footnote") return;
    if (node.attrs.citationId !== null) version = 3;
    else if (version === 1) version = 2;
  });
  return version;
}

export function fromEditor(document: Node): ManuscriptDocument {
  const blocks: unknown[] = [];
  document.forEach((block) => {
    if (block.isTextblock) {
      const runs: unknown[] = [];
      block.forEach((run) => runs.push(inlineRun(run)));
      blocks.push({ kind: block.type.name, ...block.attrs, runs });
    } else {
      blocks.push(atomBlock(block));
    }
  });
  return documentSchema.parse({ version: versionOf(document), blocks });
}
