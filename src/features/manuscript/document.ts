export type Emphasis = "bold" | "italic";
export interface TextRun {
  text: string;
  marks: Emphasis[];
}
export type TextBlock =
  | { id: string; kind: "paragraph" | "quotation"; runs: TextRun[] }
  | { id: string; kind: "heading"; level: 1 | 2 | 3; runs: TextRun[] };
/**
 * Identifying details of a picture file a book transfer deliberately left
 * out. They describe the original file only; they never refer to a stored
 * asset, so they are never matched to pictures already in a book.
 */
export interface OmittedPictureSource {
  name: string;
  mediaType: "image/jpeg" | "image/png" | "image/webp";
  size: number;
  width: number;
  height: number;
  sha256: string;
}
interface PictureFields {
  id: string;
  kind: "picture";
  caption: string;
  alt: string;
  decorative: boolean;
  width: "small" | "medium" | "full";
}
/** A picture whose file is stored in this browser. */
export type AvailablePicture = PictureFields & { assetId: string };
/** A picture whose file was omitted by a book transfer and awaits reattaching. */
export type OmittedPicture = PictureFields & { omitted: OmittedPictureSource };
export type Block =
  | TextBlock
  | { id: string; kind: "scene-break" }
  | AvailablePicture
  | OmittedPicture
  | { id: string; kind: "picture-placeholder"; description: string };
export interface ManuscriptDocument {
  version: 1;
  blocks: Block[];
}
export type PictureBlock = AvailablePicture | OmittedPicture;
export type PlaceholderBlock = Extract<Block, { kind: "picture-placeholder" }>;
/** Blocks placed between paragraphs: pictures and editor-only placeholders. */
export type MediaBlock = PictureBlock | PlaceholderBlock;

export const isOmittedPicture = (block: Block): block is OmittedPicture =>
  block.kind === "picture" && "omitted" in block;
