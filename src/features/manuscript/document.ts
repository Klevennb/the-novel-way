export type Emphasis = "bold" | "italic";
export interface TextRun {
  text: string;
  marks: Emphasis[];
}
export type TextBlock =
  | { id: string; kind: "paragraph" | "quotation"; runs: TextRun[] }
  | { id: string; kind: "heading"; level: 1 | 2 | 3; runs: TextRun[] };
export type Block =
  | TextBlock
  | { id: string; kind: "scene-break" }
  | {
      id: string;
      kind: "picture";
      assetId: string;
      caption: string;
      alt: string;
      decorative: boolean;
      width: "small" | "medium" | "full";
    }
  | { id: string; kind: "picture-placeholder"; description: string };
export interface ManuscriptDocument {
  version: 1;
  blocks: Block[];
}
export type PictureBlock = Extract<Block, { kind: "picture" }>;
export type PlaceholderBlock = Extract<Block, { kind: "picture-placeholder" }>;
/** Blocks placed between paragraphs: pictures and editor-only placeholders. */
export type MediaBlock = PictureBlock | PlaceholderBlock;
