import { z } from "zod";
import { citationSchema } from "../citations/content";
import { sha256Hex } from "../media";
import type { ReaderBlock, ReaderChapter } from "../reader";
import { ROUND_DEFAULTS, type PreparedRound } from "./prepared-round";
import type { ManifestChapter, RoundRecord } from "./sharing-contract";
import type { Answer } from "./sharing-ports";

const id = z.string().min(1).max(200);
const textRun = z.strictObject({
  text: z.string(),
  marks: z.array(z.enum(["bold", "italic"])),
});
const marker = z.discriminatedUnion("kind", [
  z.strictObject({
    id,
    number: z.number().int().positive(),
    label: z.string(),
    kind: z.literal("footnote"),
    body: z.string(),
  }),
  z.strictObject({
    id,
    number: z.number().int().positive(),
    label: z.string(),
    kind: z.literal("citation"),
    citation: citationSchema.nullable(),
  }),
]);
const runs = z.array(z.union([textRun, marker]));
const block: z.ZodType<ReaderBlock> = z.union([
  z.strictObject({
    id,
    kind: z.enum(["paragraph", "quotation"]),
    runs,
  }),
  z.strictObject({
    id,
    kind: z.literal("heading"),
    level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    runs,
  }),
  z.strictObject({ id, kind: z.literal("scene-break") }),
  z.strictObject({
    id,
    kind: z.literal("picture"),
    assetId: z.string(),
    caption: z.string(),
    alt: z.string(),
    width: z.enum(["small", "medium", "full"]),
  }),
  z.strictObject({ id, kind: z.literal("caption"), caption: z.string() }),
]);
/** A shared chapter as the service returns it: reader content only. */
export const sharedChapterSchema: z.ZodType<ReaderChapter> = z.strictObject({
  id,
  title: z.string(),
  blocks: z.array(block),
});

/**
 * Parse one stored chapter. It must be the chapter the manifest names, and
 * every picture it shows must be one the manifest lists, or it is refused.
 */
export function readSharedChapter(
  text: string,
  expected: RoundRecord["manifest"]["chapters"][number],
  pictures: ReadonlySet<string>,
): ReaderChapter | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return undefined;
  }
  const result = sharedChapterSchema.safeParse(parsed);
  if (!result.success || result.data.id !== expected.id) return undefined;
  const unlisted = result.data.blocks.some(
    (item) => item.kind === "picture" && !pictures.has(item.assetId),
  );
  return unlisted ? undefined : result.data;
}

/** Both authors and invited readers verify every downloaded part. */
export async function verifiedPart(
  part: Answer<Uint8Array>,
  sha256: string,
): Promise<Answer<Uint8Array>> {
  if (!part.ok) return part;
  return (await sha256Hex(part.value)) === sha256
    ? part
    : { ok: false, error: "unavailable" };
}

export async function verifiedChapter(
  part: Answer<Uint8Array>,
  entry: ManifestChapter,
  pictures: ReadonlySet<string>,
): Promise<Answer<ReaderChapter>> {
  const checked = await verifiedPart(part, entry.sha256);
  if (!checked.ok) return checked;
  const chapter = readSharedChapter(
    new TextDecoder().decode(checked.value),
    entry,
    pictures,
  );
  return chapter
    ? { ok: true, value: chapter }
    : { ok: false, error: "unavailable" };
}

/** The published copy in the preview's shape, so it renders as reviewed. */
export function publishedRound(
  record: RoundRecord,
  chapters: readonly ReaderChapter[],
): PreparedRound {
  return {
    name: record.round.name,
    title: record.manifest.title,
    chapters: record.manifest.chapters.flatMap((entry, index) => {
      const content = chapters[index];
      return content
        ? [{ ...content, words: entry.words, position: entry.position }]
        : [];
    }),
    assetIds: record.manifest.pictures.map((picture) => picture.assetId),
    absent: 0,
    settings: ROUND_DEFAULTS,
  };
}
