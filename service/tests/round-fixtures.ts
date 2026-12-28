import {
  planUpload,
  ROUND_DEFAULTS,
  type PictureFiles,
  type PreparedChapter,
  type PreparedRound,
  type PublishRequest,
  type SharedPictureFile,
} from "../../src/features/beta-reading";

export const HARBOUR_PICTURE = "00000000-0000-4000-8000-000000000001";
export const LANTERN_PICTURE = "00000000-0000-4000-8000-000000000002";

/** Distinct picture bytes; the service stores them without decoding. */
export const pictureFile = (seed: number, size = 2048): SharedPictureFile => ({
  mediaType: "image/png",
  width: 40,
  height: 30,
  bytes: Uint8Array.from({ length: size }, (_, index) => (index * seed) % 251),
});

export function pictureFiles(
  files: Record<string, SharedPictureFile> = {
    [HARBOUR_PICTURE]: pictureFile(7),
    [LANTERN_PICTURE]: pictureFile(11),
  },
): PictureFiles {
  return { read: async (assetId) => files[assetId] };
}

export function chapter(
  id: string,
  title: string,
  text: string,
  position: number,
  pictureId?: string,
): PreparedChapter {
  return {
    id,
    title,
    words: text.split(/\s+/).length,
    position,
    blocks: [
      { id: `${id}-p`, kind: "paragraph", runs: [{ text, marks: [] }] },
      ...(pictureId
        ? [
            {
              id: `${id}-pic`,
              kind: "picture" as const,
              assetId: pictureId,
              caption: "The harbour at dusk",
              alt: "Boats under a red sky",
              width: "medium" as const,
            },
          ]
        : []),
    ],
  };
}

export function preparedRound(
  chapters: PreparedChapter[] = [
    chapter(
      "c1",
      "Harbour",
      "Boats rocked against the pier.",
      0,
      HARBOUR_PICTURE,
    ),
    chapter(
      "c2",
      "Lantern",
      "The lantern swung in the wind.",
      1,
      LANTERN_PICTURE,
    ),
    chapter("c3", "", "Morning came quietly.", 2),
  ],
): PreparedRound {
  const assetIds = [
    ...new Set(
      chapters.flatMap((item) =>
        item.blocks.flatMap((block) =>
          block.kind === "picture" ? [block.assetId] : [],
        ),
      ),
    ),
  ];
  return {
    name: "",
    title: "The Harbour",
    chapters,
    assetIds,
    absent: 0,
    settings: ROUND_DEFAULTS,
  };
}

/** A confirmed copy, ready to publish under a new round ID. */
export async function publishRequest(
  name: string,
  round: PreparedRound = preparedRound(),
  files: PictureFiles = pictureFiles(),
  closesAt: string | null = null,
): Promise<PublishRequest> {
  const planned = await planUpload(round, files);
  if (planned.kind !== "ready") throw new Error(`Not ready: ${planned.kind}`);
  return { roundId: crypto.randomUUID(), name, plan: planned.plan, closesAt };
}
