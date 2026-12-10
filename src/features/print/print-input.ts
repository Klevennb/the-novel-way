import { z } from "zod";
import { sha256Hex } from "../media";
import { printLayoutSchema } from "./print-layout";
import {
  printManuscriptSchema,
  printPictureIds,
  type PrintManuscript,
} from "./print-content";

/**
 * Bump when rendering changes what a given input prints, so artifacts made
 * by an earlier renderer are never mistaken for current ones.
 */
export const PRINT_RENDERER_VERSION = 1;
/** The bundled print fonts; a unit test keeps this in step with packages. */
export const PRINT_FONT_VERSION = "noto-serif@5.3.0+noto-sans@5.3.1";

const dimension = z.number().int().positive();
/** A stored picture's display copy, the bytes print embeds. */
export const printPictureSchema = z.strictObject({
  id: z.string().min(1),
  mediaType: z.enum(["image/jpeg", "image/png"]),
  width: dimension,
  height: dimension,
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  bytes: z.instanceof(Uint8Array),
});
export type PrintPicture = z.infer<typeof printPictureSchema>;

export const frontMatterSchema = z.strictObject({
  titlePage: z.boolean(),
  contents: z.boolean(),
});
export type FrontMatter = z.infer<typeof frontMatterSchema>;
/** Ticket 18 makes front matter configurable; until then none is printed. */
export const noFrontMatter: FrontMatter = { titlePage: false, contents: false };

/**
 * Everything one PDF is made from, and nothing else. It is immutable once
 * built: the renderer receives a validated copy.
 */
export const printInputSchema = z
  .strictObject({
    manuscript: printManuscriptSchema,
    pictures: z.array(printPictureSchema),
    layout: printLayoutSchema,
    frontMatter: frontMatterSchema,
  })
  .superRefine((input, context) => {
    const supplied = new Set(input.pictures.map((picture) => picture.id));
    const wanted = printPictureIds(input.manuscript);
    if (
      supplied.size !== input.pictures.length ||
      supplied.size !== wanted.length ||
      wanted.some((id) => !supplied.has(id))
    )
      context.addIssue({
        code: "custom",
        message: "Print pictures must be exactly those the manuscript uses.",
      });
  });
export type PrintInput = z.infer<typeof printInputSchema>;

/** A stored picture the manuscript prints is unavailable or damaged. */
export class MissingPrintPictureError extends Error {
  constructor(readonly chapterTitle: string) {
    super(
      `A picture in “${chapterTitle}” is missing or damaged, so no PDF was made. Reattach it from the Pictures panel in the editor, or restore a full backup.`,
    );
    this.name = "MissingPrintPictureError";
  }
}

/**
 * Assemble the input for a PDF. `pictures` holds whatever the picture store
 * returned; a picture the manuscript uses but the store lacks stops printing,
 * because a PDF must never silently drop a picture.
 */
export function buildPrintInput(
  manuscript: PrintManuscript,
  pictures: ReadonlyMap<string, PrintPicture>,
  layout: PrintInput["layout"],
  frontMatter: FrontMatter,
): PrintInput {
  const used: PrintPicture[] = [];
  for (const chapter of manuscript.chapters)
    for (const block of chapter.blocks) {
      if (block.kind !== "picture") continue;
      const picture = pictures.get(block.assetId);
      if (!picture) throw new MissingPrintPictureError(chapter.title);
      if (!used.includes(picture)) used.push(picture);
    }
  return printInputSchema.parse({
    manuscript,
    pictures: used,
    layout,
    frontMatter,
  });
}

/**
 * The artifact key: a hash of every input that can change the PDF. Picture
 * bytes are represented by their hash, which the renderer verifies, so two
 * inputs with the same key always print the same pages.
 */
export async function printKey(input: PrintInput): Promise<string> {
  const description = JSON.stringify({
    renderer: PRINT_RENDERER_VERSION,
    fonts: PRINT_FONT_VERSION,
    layout: input.layout,
    frontMatter: input.frontMatter,
    manuscript: input.manuscript,
    pictures: input.pictures.map(
      ({ id, mediaType, width, height, sha256 }) => ({
        id,
        mediaType,
        width,
        height,
        sha256,
      }),
    ),
  });
  return sha256Hex(new TextEncoder().encode(description));
}
