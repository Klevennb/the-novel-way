import { z } from "zod";
import { inspectImage, type ImageInfo } from "./image-format";

/** Longest edge of the local display derivative, in pixels. */
export const DISPLAY_EDGE = 1600;
/** Longest kept original file name, for later identification only. */
export const MAX_SOURCE_NAME = 255;

const size = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const side = z.number().int().positive();
const sha256 = z.string().regex(/^[a-f0-9]{64}$/);
/**
 * Asset IDs are lowercase UUIDs so they can name backup archive entries
 * safely. Display order and content never appear in an ID.
 */
export const assetIdSchema = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);

/**
 * An immutable stored picture: the original bytes as uploaded plus one local
 * display derivative. Caption and alt text belong to each picture block, not
 * to the shared asset.
 */
export const assetMetadataSchema = z.strictObject({
  id: assetIdSchema,
  name: z.string().max(MAX_SOURCE_NAME),
  addedAt: z.iso.datetime(),
  mediaType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  size,
  width: side,
  height: side,
  sha256,
  display: z.strictObject({
    mediaType: z.enum(["image/jpeg", "image/png"]),
    size,
    width: side.max(DISPLAY_EDGE),
    height: side.max(DISPLAY_EDGE),
    sha256,
  }),
});
export type AssetMetadata = z.infer<typeof assetMetadataSchema>;

/** Metadata with both byte payloads, as stored locally and in backups. */
export const pictureAssetSchema = z
  .strictObject({
    metadata: assetMetadataSchema,
    original: z.instanceof(Uint8Array),
    display: z.instanceof(Uint8Array),
  })
  .refine(
    (asset) =>
      asset.original.length === asset.metadata.size &&
      asset.display.length === asset.metadata.display.size,
    "Picture bytes do not match their recorded sizes.",
  );
export type PictureAsset = z.infer<typeof pictureAssetSchema>;

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes));
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

const sameImage = (info: ImageInfo, expected: ImageInfo) =>
  info.mediaType === expected.mediaType &&
  info.width === expected.width &&
  info.height === expected.height;

/**
 * Check that stored or imported bytes are exactly the recorded picture:
 * hashes, formats and dimensions must all agree.
 */
export async function verifyPictureAsset(raw: unknown): Promise<PictureAsset> {
  const asset = pictureAssetSchema.parse(raw);
  const { metadata } = asset;
  if (
    (await sha256Hex(asset.original)) !== metadata.sha256 ||
    (await sha256Hex(asset.display)) !== metadata.display.sha256 ||
    !sameImage(inspectImage(asset.original), metadata) ||
    !sameImage(inspectImage(asset.display), metadata.display)
  )
    throw new Error(
      "A picture file does not match its recorded hash or dimensions.",
    );
  return asset;
}

/** Picture storage and display, implemented by a platform adapter. */
export interface PictureLibrary {
  /**
   * Validate, derive and durably store a picture. Resolves only after its
   * bytes are committed, so a manuscript reference never precedes them.
   */
  add(file: Blob, name: string): Promise<AssetMetadata>;
  /** A local display URL with its pixel size, or undefined if unavailable. */
  display(
    assetId: string,
  ): Promise<{ url: string; width: number; height: number } | undefined>;
  /** Release display URLs created by this library. */
  dispose(): void;
}
