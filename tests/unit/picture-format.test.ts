import { expect, test } from "vitest";
import {
  checkPictureSize,
  inspectImage,
  MAX_PICTURE_BYTES,
  MAX_PICTURE_DIMENSION,
  PictureRejectedError,
  verifyPictureAsset,
} from "../../src/features/media";
import {
  jpeg,
  pictureAsset,
  png,
  webpExtended,
  webpLossless,
  webpLossy,
} from "./image-fixtures";

test.each([
  ["PNG", png(7, 5), "image/png"],
  ["baseline JPEG", jpeg(640, 480), "image/jpeg"],
  ["progressive JPEG", jpeg(640, 480, 0xc2), "image/jpeg"],
  ["lossy WebP", webpLossy(640, 480), "image/webp"],
  ["lossless WebP", webpLossless(640, 480), "image/webp"],
  ["extended WebP", webpExtended(640, 480), "image/webp"],
] as const)("identifies %s by its bytes", (_name, bytes, mediaType) => {
  const expected = mediaType === "image/png" ? [7, 5] : [640, 480];
  expect(inspectImage(bytes)).toEqual({
    mediaType,
    width: expected[0],
    height: expected[1],
  });
});

test("skips JPEG fill bytes, restart markers and metadata before the frame", () => {
  const bytes = jpeg(32, 16);
  // Insert a restart marker and a fill byte between APP0 and the frame.
  const withMarkers = new Uint8Array([
    ...bytes.subarray(0, 22),
    0xff,
    0xd0,
    0xff,
    ...bytes.subarray(22),
  ]);
  expect(inspectImage(withMarkers)).toMatchObject({ width: 32, height: 16 });
});

test.each([
  ["GIF", new TextEncoder().encode("GIF89a\x01\x00\x01\x00")],
  [
    "SVG",
    new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'/>"),
  ],
  ["empty file", new Uint8Array()],
  ["RIFF audio", new TextEncoder().encode("RIFF\x04\x00\x00\x00WAVE")],
])("rejects unsupported %s files", (_name, bytes) => {
  expect(() => inspectImage(bytes)).toThrow(/JPEG, PNG or WebP/);
});

test.each([
  ["truncated PNG", png(2, 2).subarray(0, 20)],
  [
    "PNG without a header chunk",
    (() => {
      const bytes = png(2, 2);
      bytes.set([0x41, 0x41, 0x41, 0x41], 12);
      return bytes;
    })(),
  ],
  ["JPEG without a frame", new Uint8Array([0xff, 0xd8, 0xff, 0xd9])],
  [
    "JPEG with a broken marker",
    new Uint8Array([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0, 0, 0x12, 0x34, 0, 0,
    ]),
  ],
  [
    "JPEG ending at its scan",
    new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0x00, 0x02]),
  ],
  [
    "JPEG with a zero segment length",
    new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x00, 0, 0]),
  ],
  ["truncated WebP", webpLossy(10, 10).subarray(0, 28)],
  [
    "WebP without a start code",
    (() => {
      const bytes = webpLossy(10, 10);
      bytes[23] = 0;
      return bytes;
    })(),
  ],
  [
    "lossless WebP without its signature",
    (() => {
      const bytes = webpLossless(10, 10);
      bytes[20] = 0;
      return bytes;
    })(),
  ],
  [
    "unknown WebP chunk",
    (() => {
      const bytes = webpExtended(10, 10);
      bytes.set(new TextEncoder().encode("ALPH"), 12);
      return bytes;
    })(),
  ],
  ["zero-width PNG", png(0, 2)],
])("rejects a %s as damaged", (_name, bytes) => {
  expect(() => inspectImage(bytes)).toThrow(/incomplete or damaged/);
});

test("bounds file size, sides and pixel count before decoding", () => {
  expect(() => checkPictureSize(MAX_PICTURE_BYTES)).not.toThrow();
  expect(() => checkPictureSize(MAX_PICTURE_BYTES + 1)).toThrow(
    PictureRejectedError,
  );
  expect(() => inspectImage(new Uint8Array(MAX_PICTURE_BYTES + 1))).toThrow(
    /larger than 20 MiB/,
  );
  expect(() => inspectImage(jpeg(MAX_PICTURE_DIMENSION + 1, 10))).toThrow(
    /Resize it/,
  );
  // 8000 × 6000 is within each side but over the 40 megapixel ceiling.
  expect(() => inspectImage(jpeg(8000, 6000))).toThrow(/megapixels/);
  expect(inspectImage(jpeg(MAX_PICTURE_DIMENSION, 2000))).toMatchObject({
    width: MAX_PICTURE_DIMENSION,
  });
});

test("stored pictures must match their hashes, formats and dimensions", async () => {
  const asset = await pictureAsset();
  await expect(verifyPictureAsset(asset)).resolves.toEqual(asset);
  const tampered = { ...asset, original: png(4, 3, 10) };
  await expect(
    verifyPictureAsset({
      ...tampered,
      metadata: { ...asset.metadata, size: tampered.original.length },
    }),
  ).rejects.toThrow(/hash or dimensions/);
  await expect(
    verifyPictureAsset(await pictureAsset({ width: 5 })),
  ).rejects.toThrow(/hash or dimensions/);
  await expect(
    verifyPictureAsset({
      ...asset,
      display: asset.display.subarray(1),
    }),
  ).rejects.toThrow(/recorded sizes/);
  await expect(
    verifyPictureAsset(await pictureAsset({ id: "not-a-uuid" })),
  ).rejects.toThrow();
});
