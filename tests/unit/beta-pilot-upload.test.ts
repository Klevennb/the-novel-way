import { describe, expect, test } from "vitest";
import {
  prepareRound,
  WHOLE_MANUSCRIPT,
} from "../../src/features/beta-reading";
import {
  pilotQuestions,
  planUpload,
} from "../../experiments/beta-pilot/client/round-upload";
import {
  PILOT_BOOK,
  pilotBook,
  pilotPictures,
  revisedPilotBook,
} from "../../experiments/beta-pilot/fixtures/pilot-book";
import { versionManifestSchema } from "../../experiments/beta-pilot/worker/schema";
import { countWords } from "../../src/features/manuscript";

const draft = { name: "Spring readers", selection: WHOLE_MANUSCRIPT };
const pictureMap = () =>
  new Map(
    pilotPictures().map((picture) => [
      picture.assetId,
      { mediaType: picture.mediaType, bytes: picture.bytes },
    ]),
  );

describe("pilot upload plan", () => {
  test("represents the illustrated 150,000-word manuscript", () => {
    const book = pilotBook();
    const words = [book.chapter, ...book.remainingChapters]
      .flatMap((chapter) => (chapter ? [chapter] : []))
      .reduce((sum, chapter) => sum + countWords(chapter.document), 0);
    // 150,000 words of prose; the shared counter also counts each two-word caption.
    expect(words).toBe(PILOT_BOOK.words + 2 * PILOT_BOOK.pictures);
    expect(prepareRound(book, draft).assetIds).toHaveLength(
      PILOT_BOOK.pictures,
    );
  });

  test("addresses every part by content and lists each picture once", async () => {
    const round = prepareRound(pilotBook(), draft);
    const plan = await planUpload(round, pictureMap(), pilotQuestions(round));
    expect(versionManifestSchema.parse(plan.manifest)).toEqual(plan.manifest);
    expect(plan.chapters).toHaveLength(PILOT_BOOK.chapters);
    expect(plan.pictures).toHaveLength(PILOT_BOOK.pictures);
    expect(new Set(plan.manifest.pictures).size).toBe(PILOT_BOOK.pictures);
    expect(plan.unavailable).toEqual([]);
    expect(plan.manifest.chapters.map((chapter) => chapter.id)).toEqual(
      round.chapters.map((chapter) => chapter.id),
    );
  });

  test("a revision only changes the hashes of changed chapters", async () => {
    const pictures = pictureMap();
    const first = await planUpload(
      prepareRound(pilotBook(), draft),
      pictures,
      [],
    );
    const revised = await planUpload(
      prepareRound(revisedPilotBook(), draft),
      pictures,
      [],
    );
    const before = new Set(first.chapters.map((part) => part.sha256));
    const changed = revised.chapters.filter((part) => !before.has(part.sha256));
    // Five revised chapters and the inserted interlude. The chapters after the
    // insertion moved, but moving alone must not force a new upload.
    expect(changed).toHaveLength(6);
    expect(revised.manifest.chapters[10]?.id).toBe("chapter-new");
  });

  test("stops before upload when a selected picture is unavailable locally", async () => {
    const pictures = pictureMap();
    const [missing] = pictures.keys();
    if (missing) pictures.delete(missing);
    const plan = await planUpload(
      prepareRound(pilotBook(), draft),
      pictures,
      [],
    );
    expect(plan.unavailable).toEqual([missing]);
    expect(plan.manifest.pictures).toHaveLength(PILOT_BOOK.pictures - 1);
  });

  test("a questionnaire change adds questions without touching chapters", () => {
    const round = prepareRound(pilotBook(), draft);
    const base = pilotQuestions(round);
    const extended = pilotQuestions(round, true);
    expect(extended.slice(0, base.length)).toEqual(base);
    expect(extended).toHaveLength(base.length + 1);
  });
});
