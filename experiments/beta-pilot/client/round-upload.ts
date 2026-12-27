import type { PreparedRound } from "../../../src/features/beta-reading";
import type { VersionManifest } from "../worker/schema";

/** Picture bytes the local book holds, by asset ID; absent when unavailable. */
export interface PictureSource {
  mediaType: string;
  bytes: Uint8Array;
}

export interface UploadPart {
  sha256: string;
  body: Uint8Array;
}

export interface UploadPlan {
  manifest: VersionManifest;
  chapters: UploadPart[];
  pictures: (UploadPart & { mediaType: string })[];
  /** Selected pictures the local book cannot supply; sharing must stop. */
  unavailable: string[];
}

const encoder = new TextEncoder();

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes));
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Turn the locally prepared copy into content-addressed parts. Each chapter
 * carries the picture hashes it shows, so a changed picture yields a new
 * chapter hash and an unchanged chapter is never uploaded twice.
 */
export async function planUpload(
  round: PreparedRound,
  pictures: ReadonlyMap<string, PictureSource>,
  questions: VersionManifest["questions"],
  message?: string,
): Promise<UploadPlan> {
  const pictureParts = new Map<string, UploadPart & { mediaType: string }>();
  const hashes = new Map<string, string>();
  const unavailable: string[] = [];
  for (const assetId of round.assetIds) {
    const source = pictures.get(assetId);
    if (!source) {
      unavailable.push(assetId);
      continue;
    }
    const sha256 = await sha256Hex(source.bytes);
    hashes.set(assetId, sha256);
    pictureParts.set(sha256, {
      sha256,
      body: source.bytes,
      mediaType: source.mediaType,
    });
  }
  const chapters: UploadPart[] = [];
  const entries: VersionManifest["chapters"] = [];
  for (const chapter of round.chapters) {
    const shown = Object.fromEntries(
      chapter.blocks.flatMap((block) =>
        block.kind === "picture" && hashes.has(block.assetId)
          ? [[block.assetId, hashes.get(block.assetId)]]
          : [],
      ),
    );
    // Position comes from manifest order. Hashing it would make one inserted
    // chapter change, and re-upload, every chapter after it.
    const content = {
      id: chapter.id,
      title: chapter.title,
      words: chapter.words,
      blocks: chapter.blocks,
    };
    const body = encoder.encode(
      JSON.stringify({ ...content, pictures: shown }),
    );
    const sha256 = await sha256Hex(body);
    chapters.push({ sha256, body });
    entries.push({
      id: chapter.id,
      title: chapter.title,
      sha256,
      words: chapter.words,
    });
  }
  return {
    manifest: {
      title: round.title,
      chapters: entries,
      pictures: [...pictureParts.keys()],
      questions,
      ...(message ? { message } : {}),
    },
    chapters,
    pictures: [...pictureParts.values()],
    unavailable,
  };
}

/** Questionnaires for the pilot: one after every fifth chapter and one at the end. */
export function pilotQuestions(
  round: PreparedRound,
  extra = false,
): VersionManifest["questions"] {
  const chapterQuestions = round.chapters
    .filter((_, index) => index % 5 === 4)
    .flatMap((chapter) => [
      {
        id: `${chapter.id}-pace`,
        kind: "rating" as const,
        prompt: "How was the pace?",
        after: chapter.id,
        required: false,
      },
      {
        id: `${chapter.id}-clear`,
        kind: "yes-no-unsure" as const,
        prompt: "Was anything unclear?",
        after: chapter.id,
        required: false,
      },
    ]);
  const end = [
    {
      id: "end-overall",
      kind: "long-text" as const,
      prompt: "What stayed with you?",
      after: "end",
      required: true,
    },
    {
      id: "end-favourite",
      kind: "single-choice" as const,
      prompt: "Which thread interested you most?",
      after: "end",
      required: false,
      choices: ["The harbour", "The journey", "The lantern"],
    },
  ];
  const added = extra
    ? [
        {
          id: "end-ending",
          kind: "short-text" as const,
          prompt: "Describe the ending in a word.",
          after: "end",
          required: false,
        },
      ]
    : [];
  return [...chapterQuestions, ...end, ...added];
}
