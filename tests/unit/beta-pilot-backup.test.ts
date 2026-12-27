import { describe, expect, test } from "vitest";
import { strToU8, unzipSync, zipSync } from "fflate";
import {
  prepareRound,
  WHOLE_MANUSCRIPT,
} from "../../src/features/beta-reading";
import { decodeBackup, encodeBackup } from "../../src/features/recovery";
import {
  APP_LIMITS,
  ArchiveTooLargeError,
  decodeRoundBackup,
  encodeRoundBackup,
  type RoundArchive,
} from "../../experiments/beta-pilot/backup/round-backup";
import {
  pilotQuestions,
  planUpload,
} from "../../experiments/beta-pilot/client/round-upload";
import {
  pilotBook,
  pilotPicture,
  pilotPictures,
  pilotSnapshot,
  revisedPilotBook,
  type BookShape,
} from "../../experiments/beta-pilot/fixtures/pilot-book";
import { richSnapshot } from "./transfer-fixtures";

const SHAPE: BookShape = { words: 3000, chapters: 12, pictures: 3 };
const ROUND_ID = "3f1d2c4b-5a69-4788-9a0b-1c2d3e4f5a6b";
const draft = { name: "Spring readers", selection: WHOLE_MANUSCRIPT };

/** Three versions, a picture the book no longer holds, and feedback. */
async function completeRound(): Promise<RoundArchive> {
  const pictures = new Map(
    [...pilotPictures(SHAPE), pilotPicture(99)].map((p) => [
      p.assetId,
      { mediaType: p.mediaType, bytes: p.bytes },
    ]),
  );
  const first = prepareRound(pilotBook(SHAPE), draft);
  // The first version also showed a picture that was later removed from the book.
  const firstWithExtra = {
    ...first,
    assetIds: [...first.assetIds, pilotPicture(99).assetId],
  };
  const revised = prepareRound(revisedPilotBook(SHAPE), draft);
  const plans = [
    await planUpload(firstWithExtra, pictures, pilotQuestions(first)),
    await planUpload(
      revised,
      pictures,
      pilotQuestions(revised),
      "Tightened the middle.",
    ),
    await planUpload(revised, pictures, pilotQuestions(revised, true)),
  ];
  return {
    roundId: ROUND_ID,
    name: "Spring readers",
    state: "closed",
    synchronizedAt: "2026-12-26T12:00:00.000Z",
    versions: plans.map((plan, index) => ({
      number: index + 1,
      publishedAt: `2026-12-2${index + 1}T09:00:00.000Z`,
      manifest: plan.manifest,
    })),
    feedback: [1, 2, 3].map((seq) => ({
      seq,
      version: seq,
      reader: "a1b2c3d4e5f60718",
      receivedAt: "2026-12-25T10:00:00.000Z",
      submission: {
        text: `Response ${seq}`,
        answers: [{ questionId: "end-overall", value: "The lantern." }],
      },
    })),
    pictureTypes: Object.fromEntries(
      plans.flatMap((plan) =>
        plan.pictures.map((p) => [p.sha256, p.mediaType]),
      ),
    ),
    chapters: new Map(
      plans.flatMap((plan) => plan.chapters.map((c) => [c.sha256, c.body])),
    ),
    pictures: new Map(
      plans.flatMap((plan) => plan.pictures.map((p) => [p.sha256, p.body])),
    ),
  };
}

describe("round backup prototype", () => {
  test("round-trips a complete round with its book", async () => {
    const snapshot = pilotSnapshot(pilotBook(SHAPE), SHAPE);
    const round = await completeRound();
    const decoded = await decodeRoundBackup(
      await encodeRoundBackup(snapshot, [round]),
    );
    expect(decoded.damaged).toEqual([]);
    expect(decoded.snapshot.active).toEqual(snapshot.active);
    expect(decoded.rounds).toEqual([round]);
  });

  test("stores a picture the book already holds only once", async () => {
    const snapshot = pilotSnapshot(pilotBook(SHAPE), SHAPE);
    const archive = await encodeRoundBackup(snapshot, [await completeRound()]);
    const roundPictures = Object.keys(unzipSync(archive)).filter((path) =>
      path.includes("/pictures/"),
    );
    // Only the picture the book no longer holds needs its own copy.
    expect(roundPictures).toEqual([
      `beta-reading/${ROUND_ID}/pictures/${pilotPicture(99).sha256}`,
    ]);
  });

  test("today's app refuses a backup that holds rounds, so adding them is a format change", async () => {
    const archive = await encodeRoundBackup(
      pilotSnapshot(pilotBook(SHAPE), SHAPE),
      [await completeRound()],
    );
    await expect(decodeBackup(archive)).rejects.toThrow(
      /Unsafe or duplicate archive path/,
    );
  });

  test("restores older backups without rounds exactly as the app does", async () => {
    const { snapshot } = await richSnapshot();
    const archive = await encodeBackup(snapshot);
    const decoded = await decodeRoundBackup(archive);
    expect(decoded).toEqual({
      snapshot: await decodeBackup(archive),
      rounds: [],
      damaged: [],
    });
  });

  test("restores a format 1 backup from before pictures", async () => {
    const plain = pilotSnapshot(
      pilotBook({ words: 300, chapters: 2, pictures: 0 }),
      { words: 0, chapters: 0, pictures: 0 },
    );
    const entries = unzipSync(
      await encodeBackup({ active: plain.active, recovery: [] }),
    );
    const manifest = JSON.parse(
      new TextDecoder().decode(entries["manifest.json"]),
    ) as Record<string, unknown>;
    delete manifest.assets;
    entries["manifest.json"] = strToU8(
      JSON.stringify({ ...manifest, formatVersion: 1 }),
    );
    const decoded = await decodeRoundBackup(zipSync(entries));
    expect(decoded.snapshot.active).toEqual(plain.active);
    expect(decoded.rounds).toEqual([]);
  });

  test("a damaged round is reported while the writing still restores", async () => {
    const snapshot = pilotSnapshot(pilotBook(SHAPE), SHAPE);
    const entries = unzipSync(
      await encodeRoundBackup(snapshot, [await completeRound()]),
    );
    const chapterPath = Object.keys(entries).find((path) =>
      path.includes("/chapters/"),
    );
    if (!chapterPath) throw new Error("No chapter entry");
    entries[chapterPath] = strToU8("{}");
    const decoded = await decodeRoundBackup(zipSync(entries));
    expect(decoded.snapshot.active).toEqual(snapshot.active);
    expect(decoded.rounds).toEqual([]);
    expect(decoded.damaged).toEqual([
      { roundId: ROUND_ID, problem: "A round file is missing or damaged." },
    ]);
  });

  test("refuses to write a backup past the package limit, naming the size", async () => {
    const snapshot = pilotSnapshot(pilotBook(SHAPE), SHAPE);
    const round = await completeRound();
    const limits = { ...APP_LIMITS, maxExpandedBytes: 1_000_000 };
    const refused = encodeRoundBackup(snapshot, [round], limits);
    await expect(refused).rejects.toBeInstanceOf(ArchiveTooLargeError);
    await expect(refused).rejects.toMatchObject({
      measure: "maxExpandedBytes",
      limit: 1_000_000,
    });
  });

  test("refuses to read an archive past the bounds before inflating it", async () => {
    const snapshot = pilotSnapshot(pilotBook(SHAPE), SHAPE);
    const archive = await encodeRoundBackup(snapshot, [await completeRound()]);
    await expect(
      decodeRoundBackup(archive, { ...APP_LIMITS, maxEntries: 5 }),
    ).rejects.toBeInstanceOf(ArchiveTooLargeError);
    const hostile = zipSync({
      ...unzipSync(archive),
      "beta-reading/../book.json": strToU8("{}"),
    });
    await expect(decodeRoundBackup(hostile)).rejects.toThrow(
      /Unsafe archive path/,
    );
  });
});
