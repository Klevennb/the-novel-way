import type { PrintBook } from "./model";

const pngSignature = [137, 80, 78, 71, 13, 10, 26, 10];

// React PDF warns and omits undecodable images. Reject them before rendering
// so a successful artifact never silently loses a requested picture.
export async function validatePictures(
  assets: PrintBook["assets"],
): Promise<void> {
  for (const asset of assets) {
    let bitmap: ImageBitmap;
    try {
      const encoded = asset.data.slice("data:image/png;base64,".length);
      const bytes = Uint8Array.from(atob(encoded), (character) =>
        character.charCodeAt(0),
      );
      if (pngSignature.some((byte, index) => bytes[index] !== byte))
        throw new Error("Picture bytes are not PNG data.");
      bitmap = await createImageBitmap(
        new Blob([bytes], { type: "image/png" }),
      );
    } catch (cause) {
      throw new Error(
        `Picture ${asset.id} cannot be decoded; print was stopped.`,
        { cause },
      );
    }
    try {
      if (bitmap.width !== asset.width || bitmap.height !== asset.height)
        throw new Error(
          `Picture ${asset.id} dimensions do not match its bytes; print was stopped.`,
        );
    } finally {
      bitmap.close();
    }
  }
}
