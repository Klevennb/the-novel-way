import { sha256Hex } from "../media";
import type { PrintPicture } from "./print-input";

const signatures: Record<PrintPicture["mediaType"], number[]> = {
  "image/png": [137, 80, 78, 71, 13, 10, 26, 10],
  "image/jpeg": [0xff, 0xd8, 0xff],
};

// React PDF warns and omits undecodable images. Reject them before rendering
// so a successful artifact never silently loses or distorts a picture.
export async function validatePictures(
  pictures: readonly PrintPicture[],
): Promise<void> {
  for (const picture of pictures) {
    if ((await sha256Hex(picture.bytes)) !== picture.sha256)
      throw new Error(
        `Picture ${picture.id} does not match its stored hash, so no PDF was made.`,
      );
    let bitmap: ImageBitmap;
    try {
      if (
        signatures[picture.mediaType].some(
          (byte, index) => picture.bytes[index] !== byte,
        )
      )
        throw new Error("Picture bytes do not match their type.");
      bitmap = await createImageBitmap(
        new Blob([new Uint8Array(picture.bytes)], { type: picture.mediaType }),
      );
    } catch (cause) {
      throw new Error(
        `Picture ${picture.id} cannot be decoded, so no PDF was made.`,
        { cause },
      );
    }
    try {
      if (bitmap.width !== picture.width || bitmap.height !== picture.height)
        throw new Error(
          `Picture ${picture.id} dimensions do not match its bytes, so no PDF was made.`,
        );
    } finally {
      bitmap.close();
    }
  }
}
