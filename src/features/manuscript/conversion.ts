import type { Node } from "prosemirror-model";
import type { ManuscriptDocument } from "./document";
import { documentSchema } from "./validation";
import { editorSchema } from "./editor-schema";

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
        block.runs.map((run) =>
          editorSchema.text(
            run.text,
            run.marks.map((mark) => editorSchema.mark(mark)),
          ),
        ),
      );
    }
    const { kind, ...attrs } = block;
    return editorSchema.node(kind, attrs);
  });
  return editorSchema.node("doc", { notes }, blocks);
}

export function fromEditor(document: Node): ManuscriptDocument {
  const blocks: unknown[] = [];
  document.forEach((block) => {
    if (block.isTextblock) {
      const runs: unknown[] = [];
      block.forEach((run) =>
        runs.push({
          text: run.text,
          marks: run.marks.map((mark) => mark.type.name),
        }),
      );
      blocks.push({ kind: block.type.name, ...block.attrs, runs });
    } else {
      blocks.push({ kind: block.type.name, ...block.attrs });
    }
  });
  return documentSchema.parse({ version: 1, blocks });
}
