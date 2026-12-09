/** Supported upload formats, identified by their byte signatures. */
export type PictureMediaType = "image/jpeg" | "image/png" | "image/webp";
/** Formats used for local display derivatives; both are printable. */
export type DerivativeMediaType = "image/jpeg" | "image/png";

/** Largest accepted original file. Larger photos should be resized first. */
export const MAX_PICTURE_BYTES = 20 * 1024 * 1024;
/** Widest or tallest accepted side, within supported canvas limits. */
export const MAX_PICTURE_DIMENSION = 16_384;
/** Pixel ceiling bounding decode memory (about 160 MB of RGBA). */
export const MAX_PICTURE_PIXELS = 40_000_000;

export interface ImageInfo {
  mediaType: PictureMediaType;
  width: number;
  height: number;
}

/** A picture that cannot be accepted, with an author-facing explanation. */
export class PictureRejectedError extends Error {
  override name = "PictureRejectedError";
}

const UNSUPPORTED =
  "Choose a JPEG, PNG or WebP picture. Other file types are not supported.";
const DAMAGED =
  "This picture file is incomplete or damaged. Choose another copy of it.";

const startsWith = (bytes: Uint8Array, signature: number[], at = 0) =>
  signature.every((byte, index) => bytes[at + index] === byte);
const ascii = (text: string) => Array.from(text, (char) => char.charCodeAt(0));

function view(bytes: Uint8Array) {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}
function expectValid(condition: boolean): void {
  if (!condition) throw new PictureRejectedError(DAMAGED);
}

function png(bytes: Uint8Array): ImageInfo {
  // Signature (8), IHDR length (4) and type (4), then width and height.
  expectValid(bytes.length >= 24 && startsWith(bytes, ascii("IHDR"), 12));
  const data = view(bytes);
  return {
    mediaType: "image/png",
    width: data.getUint32(16),
    height: data.getUint32(20),
  };
}

/** Start-of-frame markers carry the frame size; others are skipped. */
const FRAME_MARKERS = new Set([
  0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
]);
function jpeg(bytes: Uint8Array): ImageInfo {
  const data = view(bytes);
  let offset = 2;
  while (offset + 4 <= bytes.length) {
    expectValid(bytes[offset] === 0xff);
    const marker = bytes[offset + 1] ?? 0;
    if (marker === 0xff) {
      offset += 1; // Fill byte before a marker.
      continue;
    }
    // Restart markers and TEM stand alone; end of image means no frame.
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    expectValid(marker !== 0xd9 && marker !== 0xda);
    const length = data.getUint16(offset + 2);
    expectValid(length >= 2);
    if (FRAME_MARKERS.has(marker)) {
      expectValid(offset + 9 <= bytes.length && length >= 7);
      return {
        mediaType: "image/jpeg",
        height: data.getUint16(offset + 5),
        width: data.getUint16(offset + 7),
      };
    }
    offset += 2 + length;
  }
  throw new PictureRejectedError(DAMAGED);
}

function webp(bytes: Uint8Array): ImageInfo {
  const data = view(bytes);
  // RIFF header (12 bytes), chunk header (8) and the shortest frame header.
  expectValid(
    bytes.length >= 25 && data.getUint32(4, true) + 8 <= bytes.length,
  );
  const chunk = String.fromCharCode(...bytes.subarray(12, 16));
  const start = 20;
  const frameHeader = 10;
  if (chunk === "VP8 ") {
    expectValid(
      bytes.length >= start + frameHeader &&
        startsWith(bytes, [0x9d, 0x01, 0x2a], start + 3),
    );
    return {
      mediaType: "image/webp",
      width: data.getUint16(start + 6, true) & 0x3fff,
      height: data.getUint16(start + 8, true) & 0x3fff,
    };
  }
  if (chunk === "VP8L") {
    expectValid(bytes[start] === 0x2f);
    const bits = data.getUint32(start + 1, true);
    return {
      mediaType: "image/webp",
      width: (bits & 0x3fff) + 1,
      height: ((bits >>> 14) & 0x3fff) + 1,
    };
  }
  expectValid(chunk === "VP8X" && bytes.length >= start + frameHeader);
  const u24 = (at: number) =>
    data.getUint16(at, true) + (bytes[at + 2] ?? 0) * 0x10000;
  return {
    mediaType: "image/webp",
    width: u24(start + 4) + 1,
    height: u24(start + 7) + 1,
  };
}

function detect(bytes: Uint8Array): ImageInfo {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    return png(bytes);
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return jpeg(bytes);
  if (startsWith(bytes, ascii("RIFF")) && startsWith(bytes, ascii("WEBP"), 8))
    return webp(bytes);
  throw new PictureRejectedError(UNSUPPORTED);
}

/** Reject an oversized file before reading it into memory. */
export function checkPictureSize(byteLength: number): void {
  if (byteLength > MAX_PICTURE_BYTES)
    throw new PictureRejectedError(
      `This picture is larger than ${MAX_PICTURE_BYTES / 1024 / 1024} MiB. Save a smaller copy and try again.`,
    );
}

/**
 * Identify a picture from its bytes, never its name or declared type, and
 * check its size before any decoder allocates memory for it.
 */
export function inspectImage(bytes: Uint8Array): ImageInfo {
  checkPictureSize(bytes.length);
  const info = detect(bytes);
  expectValid(info.width > 0 && info.height > 0);
  if (
    info.width > MAX_PICTURE_DIMENSION ||
    info.height > MAX_PICTURE_DIMENSION ||
    info.width * info.height > MAX_PICTURE_PIXELS
  )
    throw new PictureRejectedError(
      `This picture is ${info.width} × ${info.height} pixels. Resize it to at most ${MAX_PICTURE_DIMENSION} pixels per side and ${MAX_PICTURE_PIXELS / 1_000_000} megapixels.`,
    );
  return info;
}
