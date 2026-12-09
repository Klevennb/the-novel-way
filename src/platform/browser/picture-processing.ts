import {
  DISPLAY_EDGE,
  MAX_SOURCE_NAME,
  checkPictureSize,
  PictureRejectedError,
  inspectImage,
  sha256Hex,
  verifyPictureAsset,
  type DerivativeMediaType,
  type PictureAsset,
} from "../../features/media";

/** Display derivative quality; visually lossless at reading sizes. */
const JPEG_QUALITY = 0.85;
const OPAQUE = 255;
const UNREADABLE =
  "This picture could not be read. It may be damaged; choose another copy.";

type Surface = OffscreenCanvas | HTMLCanvasElement;
function surface(width: number, height: number): Surface {
  if (typeof OffscreenCanvas !== "undefined")
    return new OffscreenCanvas(width, height);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}
function context(canvas: Surface) {
  const drawing = canvas.getContext("2d");
  if (!drawing || !("drawImage" in drawing) || !("getImageData" in drawing))
    throw new Error("Picture processing is unavailable in this browser.");
  return drawing;
}
async function encode(
  canvas: Surface,
  type: DerivativeMediaType,
): Promise<Uint8Array> {
  const blob =
    canvas instanceof HTMLCanvasElement
      ? await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, type, JPEG_QUALITY),
        )
      : await canvas.convertToBlob({ type, quality: JPEG_QUALITY });
  if (!blob || blob.type !== type)
    throw new Error("The browser could not prepare a display copy.");
  return new Uint8Array(await blob.arrayBuffer());
}
function opaque(pixels: Uint8ClampedArray): boolean {
  for (let alpha = 3; alpha < pixels.length; alpha += 4)
    if (pixels[alpha] !== OPAQUE) return false;
  return true;
}
/** Truncate by code point so a name never ends in half a character. */
function sourceName(name: string): string {
  let kept = "";
  for (const point of name) {
    if (kept.length + point.length > MAX_SOURCE_NAME) break;
    kept += point;
  }
  return kept;
}

/** Scale to the display edge, keeping transparency only where it exists. */
async function derive(bitmap: ImageBitmap, source: string) {
  const scale = Math.min(
    1,
    DISPLAY_EDGE / Math.max(bitmap.width, bitmap.height),
  );
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = surface(width, height);
  const drawing = context(canvas);
  drawing.drawImage(bitmap, 0, 0, width, height);
  const type: DerivativeMediaType =
    source === "image/jpeg" ||
    opaque(drawing.getImageData(0, 0, width, height).data)
      ? "image/jpeg"
      : "image/png";
  return { bytes: await encode(canvas, type), type, width, height };
}

/**
 * Validate an upload by its bytes, decode it locally and prepare a display
 * derivative. Nothing is fetched or stored; any failure leaves no trace.
 */
export async function preparePicture(
  file: Blob,
  name: string,
  id: string,
  addedAt: string,
): Promise<PictureAsset> {
  checkPictureSize(file.size);
  const original = new Uint8Array(await file.arrayBuffer());
  const info = inspectImage(original);
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(
      new Blob([original], { type: info.mediaType }),
    );
  } catch {
    throw new PictureRejectedError(UNREADABLE);
  }
  let display: Awaited<ReturnType<typeof derive>>;
  try {
    display = await derive(bitmap, info.mediaType);
  } finally {
    bitmap.close();
  }
  return verifyPictureAsset({
    metadata: {
      id,
      name: sourceName(name),
      addedAt,
      ...info,
      size: original.length,
      sha256: await sha256Hex(original),
      display: {
        mediaType: display.type,
        size: display.bytes.length,
        width: display.width,
        height: display.height,
        sha256: await sha256Hex(display.bytes),
      },
    },
    original,
    display: display.bytes,
  });
}
