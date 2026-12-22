import { Schema, type NodeSpec } from "prosemirror-model";

const textBlock = (tag: string): NodeSpec => ({
  group: "block",
  content: "inline*",
  attrs: { id: { default: null } },
  toDOM: (node) => [tag, { "data-block-id": node.attrs.id }, 0],
});
export const editorSchema = new Schema({
  nodes: {
    doc: { content: "block*", attrs: { notes: { default: [] } } },
    text: { group: "inline" },
    // One editor position, no words: the body lives in its attributes. The
    // clipboard form names the footnote so pasted copies need a decision.
    // A citation reference is the same marker with a citation identity and
    // no body, so both share numbering, selection and opening.
    footnote: {
      group: "inline",
      inline: true,
      atom: true,
      selectable: true,
      marks: "",
      attrs: { id: {}, body: { default: "" }, citationId: { default: null } },
      leafText: () => "",
      toDOM: (node) => [
        "sup",
        {
          class: "footnote-marker",
          "data-footnote-id": node.attrs.id,
          ...(node.attrs.citationId === null
            ? {}
            : { "data-citation-id": node.attrs.citationId }),
        },
      ],
    },
    paragraph: textBlock("p"),
    quotation: textBlock("blockquote"),
    heading: {
      ...textBlock("h2"),
      attrs: { id: { default: null }, level: { default: 2 } },
      toDOM: (node) => [
        `h${node.attrs.level}`,
        { "data-block-id": node.attrs.id },
        0,
      ],
    },
    "scene-break": {
      group: "block",
      atom: true,
      attrs: { id: {} },
      toDOM: () => ["hr"],
    },
    picture: {
      group: "block",
      atom: true,
      attrs: {
        id: {},
        // Exactly one source is set; the other is null in the editor only.
        assetId: { default: null },
        omitted: { default: null },
        caption: {},
        alt: {},
        decorative: {},
        width: {},
      },
      toDOM: (node) => [
        "figure",
        {
          "data-block-id": node.attrs.id,
          class: `picture picture--${node.attrs.width}`,
        },
        ["figcaption", node.attrs.caption],
      ],
    },
    "picture-placeholder": {
      group: "block",
      atom: true,
      attrs: { id: {}, description: {} },
      // Placeholders are editor-only and never reach reading content.
      toDOM: (node) => [
        "div",
        { "data-block-id": node.attrs.id, class: "picture-placeholder" },
        ["strong", "Picture placeholder"],
        ["span", node.attrs.description],
      ],
    },
  },
  marks: {
    bold: { toDOM: () => ["strong", 0] },
    italic: { toDOM: () => ["em", 0] },
  },
});
