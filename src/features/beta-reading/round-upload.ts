import { sha256Hex } from "../media";
import type { PreparedRound } from "./prepared-round";
import {
  CHAPTER_MEDIA_TYPE,
  MAX_CHAPTER_BYTES,
  MAX_PICTURE_BYTES,
  type ManifestPicture,
  type VersionManifest,
} from "./sharing-contract";

/** A picture's display rendition, as the local book stores it. */
export interface SharedPictureFile {
  mediaType: ManifestPicture["mediaType"];
  width: number;
  height: number;
  bytes: Uint8Array;
}
/** Reads the selected pictures' files from this browser; undefined when missing. */
export interface PictureFiles {
  read(assetId: string): Promise<SharedPictureFile | undefined>;
}

/** One content-addressed part: a chapter's JSON or a picture's bytes. */
export interface UploadPart {
  sha256: string;
  mediaType: string;
  body: Uint8Array;
}
export interface UploadPlan {
  manifest: VersionManifest;
  /** Every part the manifest names, by SHA-256. */
  parts: ReadonlyMap<string, UploadPart>;
}
export type PlanResult =
  | { kind: "ready"; plan: UploadPlan }
  /** Some selected pictures are missing locally; nothing may be shared. */
  | { kind: "pictures-unavailable"; count: number }
  /** A chapter or picture is larger than the service accepts. */
  | { kind: "too-large" };

const encoder = new TextEncoder();

/** A chapter's shared content. Its place in the book is kept in the manifest. */
export const chapterBody = (chapter: PreparedRound["chapters"][number]) =>
  encoder.encode(
    JSON.stringify({
      id: chapter.id,
      title: chapter.title,
      blocks: chapter.blocks,
    }),
  );

async function pictureParts(
  round: PreparedRound,
  files: PictureFiles,
): Promise<{
  parts: UploadPart[];
  pictures: ManifestPicture[];
  missing: number;
}> {
  const parts: UploadPart[] = [];
  const pictures: ManifestPicture[] = [];
  let missing = 0;
  for (const assetId of round.assetIds) {
    const file = await files.read(assetId);
    if (!file) {
      missing++;
      continue;
    }
    const sha256 = await sha256Hex(file.bytes);
    parts.push({ sha256, mediaType: file.mediaType, body: file.bytes });
    pictures.push({
      assetId,
      sha256,
      mediaType: file.mediaType,
      size: file.bytes.byteLength,
      width: file.width,
      height: file.height,
    });
  }
  return { parts, pictures, missing };
}

/**
 * Turn the confirmed prepared copy into content-addressed parts and the
 * manifest that names them. Only the prepared copy is read, so nothing
 * beyond what the author reviewed can be sent. Pictures are shared as their
 * display renditions; a missing one stops the plan rather than being
 * skipped, because readers would not receive it.
 */
export async function planUpload(
  round: PreparedRound,
  files: PictureFiles,
): Promise<PlanResult> {
  const pictures = await pictureParts(round, files);
  if (pictures.missing)
    return { kind: "pictures-unavailable", count: pictures.missing };
  const parts = new Map(pictures.parts.map((part) => [part.sha256, part]));
  const chapters: VersionManifest["chapters"] = [];
  for (const chapter of round.chapters) {
    const body = chapterBody(chapter);
    const sha256 = await sha256Hex(body);
    parts.set(sha256, { sha256, mediaType: CHAPTER_MEDIA_TYPE, body });
    chapters.push({
      id: chapter.id,
      title: chapter.title,
      position: chapter.position,
      words: chapter.words,
      sha256,
      size: body.byteLength,
    });
  }
  const tooLarge =
    chapters.some((chapter) => chapter.size > MAX_CHAPTER_BYTES) ||
    pictures.pictures.some((picture) => picture.size > MAX_PICTURE_BYTES);
  if (tooLarge) return { kind: "too-large" };
  return {
    kind: "ready",
    plan: {
      manifest: {
        title: round.title,
        chapters,
        pictures: pictures.pictures,
        settings: { ...round.settings },
      },
      parts,
    },
  };
}
