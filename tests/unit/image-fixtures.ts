import { crc32, deflateSync } from "node:zlib";
import {
  sha256Hex,
  type AssetMetadata,
  type PictureAsset,
} from "../../src/features/media";

const u32 = (value: number) => {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32BE(value);
  return bytes;
};
function chunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  return Buffer.concat([u32(data.length), body, u32(crc32(body))]);
}

/** A complete, decodable RGBA PNG filled with one colour. */
export function png(
  width: number,
  height: number,
  alpha = 255,
): Uint8Array<ArrayBuffer> {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 6, 0, 0, 0], 8); // 8-bit RGBA, no interlace.
  const row = Buffer.alloc(1 + width * 4);
  for (let x = 0; x < width; x++) row.set([200, 120, 40, alpha], 1 + x * 4);
  const pixels = Buffer.concat(Array.from({ length: height }, () => row));
  return new Uint8Array(
    Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      chunk("IHDR", header),
      chunk("IDAT", deflateSync(pixels)),
      chunk("IEND", Buffer.alloc(0)),
    ]),
  );
}

/** JPEG markers up to a baseline frame header; enough to inspect. */
export function jpeg(
  width: number,
  height: number,
  frame = 0xc0,
): Uint8Array<ArrayBuffer> {
  const app0 = [0xff, 0xe0, 0x00, 0x10, ...Buffer.from("JFIF\0"), 1, 1, 0];
  app0.push(0, 1, 0, 1, 0, 0);
  const sof = [0xff, frame, 0x00, 0x11, 8, height >> 8, height & 255];
  sof.push(width >> 8, width & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1);
  return new Uint8Array([0xff, 0xd8, 0xff, 0xff, ...app0, ...sof, 0xff, 0xd9]);
}

function riff(kind: string, data: number[]): Uint8Array<ArrayBuffer> {
  const body = Buffer.concat([
    Buffer.from("WEBP", "latin1"),
    Buffer.from(kind, "latin1"),
    Buffer.from(new Uint32Array([data.length]).buffer),
    Buffer.from(data),
  ]);
  return new Uint8Array(
    Buffer.concat([
      Buffer.from("RIFF", "latin1"),
      Buffer.from(new Uint32Array([body.length]).buffer),
      body,
    ]),
  );
}
const le16 = (value: number) => [value & 255, value >> 8];
const le24 = (value: number) => [value & 255, (value >> 8) & 255, value >> 16];
export const webpLossy = (width: number, height: number) =>
  riff("VP8 ", [0, 0, 0, 0x9d, 0x01, 0x2a, ...le16(width), ...le16(height)]);
export function webpLossless(width: number, height: number) {
  const bits = (width - 1) | ((height - 1) << 14);
  return riff("VP8L", [
    0x2f,
    ...new Uint8Array(new Uint32Array([bits]).buffer),
  ]);
}
export const webpExtended = (width: number, height: number) =>
  riff("VP8X", [0, 0, 0, 0, ...le24(width - 1), ...le24(height - 1)]);

let sequence = 0;
/** A verified picture asset: a PNG original with a JPEG display copy. */
export async function pictureAsset(
  overrides: Partial<AssetMetadata> = {},
): Promise<PictureAsset> {
  const original = png(4, 3);
  const display = jpeg(4, 3);
  const id = `0f1e2d3c-4b5a-4968-8776-${String(++sequence).padStart(12, "0")}`;
  return {
    metadata: {
      id,
      name: "harbour.png",
      addedAt: "2026-12-09T12:00:00.000Z",
      mediaType: "image/png",
      size: original.length,
      width: 4,
      height: 3,
      sha256: await sha256Hex(original),
      display: {
        mediaType: "image/jpeg",
        size: display.length,
        width: 4,
        height: 3,
        sha256: await sha256Hex(display),
      },
      ...overrides,
    },
    original,
    display,
  };
}
