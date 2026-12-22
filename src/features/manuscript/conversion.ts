import type { Node } from "prosemirror-model";
import {
  isFootnote,
  type InlineRun,
  type ManuscriptDocument,
} from "./document";
import { documentSchema } from "./validation";
import { editorSchema } from "./editor-schema";

function inlineNode(run: InlineRun): Node {
  if (isFootnote(run))
    return editorSchema.node("footnote", { id: run.id, body: run.body });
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

export function fromEditor(document: Node): ManuscriptDocument {
  const blocks: unknown[] = [];
  let hasFootnote = false;
  document.forEach((block) => {
    if (block.isTextblock) {
      const runs: unknown[] = [];
      block.forEach((run) => {
        if (run.type.name === "footnote") hasFootnote = true;
        runs.push(
          run.type.name === "footnote"
            ? { kind: "footnote", id: run.attrs.id, body: run.attrs.body }
            : {
                text: run.text,
                marks: run.marks.map((mark) => mark.type.name),
              },
        );
      });
      blocks.push({ kind: block.type.name, ...block.attrs, runs });
    } else {
      blocks.push(atomBlock(block));
    }
  });
  return documentSchema.parse({
    version: hasFootnote ? 2 : 1,
    blocks,
  });
}
