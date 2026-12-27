import type { RoundArchive } from "../backup/round-backup";
import { expectOk, type PilotClient } from "../client/pilot-client";
import type { VersionManifest } from "../worker/schema";

interface VersionsBody {
  state: "active" | "closed";
  versions: {
    number: number;
    publishedAt: string;
    manifest: VersionManifest;
  }[];
}
interface FeedbackPage {
  feedback: RoundArchive["feedback"];
  complete: boolean;
}

/** Download outstanding feedback after `after`, page by page. */
export async function syncFeedback(
  client: PilotClient,
  roundId: string,
  authorKey: string,
  after = 0,
) {
  const feedback: RoundArchive["feedback"] = [];
  let cursor = after;
  for (;;) {
    const page = expectOk(
      await client.call<FeedbackPage>(
        "sync feedback",
        "GET",
        `/rounds/${roundId}/feedback?after=${cursor}`,
        {
          credential: authorKey,
        },
      ),
      "Synchronizing feedback",
    );
    feedback.push(...page.feedback);
    cursor = page.feedback.at(-1)?.seq ?? cursor;
    if (page.complete) return { feedback, cursor };
  }
}

/**
 * Retrieve every version, part and response of a round, as archiving would,
 * before anything online is removed.
 */
export async function retrieveRound(
  client: PilotClient,
  roundId: string,
  authorKey: string,
  name: string,
): Promise<RoundArchive> {
  const { state, versions } = expectOk(
    await client.call<VersionsBody>(
      "archive versions",
      "GET",
      `/rounds/${roundId}/versions`,
      { credential: authorKey },
    ),
    "Retrieving versions",
  );
  const chapters = new Map<string, Uint8Array>();
  const pictures = new Map<string, Uint8Array>();
  const pictureTypes: Record<string, string> = {};
  for (const version of versions) {
    for (const chapter of version.manifest.chapters) {
      if (chapters.has(chapter.sha256)) continue;
      const part = await client.bytes(
        "archive chapter",
        `/rounds/${roundId}/chapters/${chapter.sha256}`,
        authorKey,
      );
      if (part.status !== 200)
        throw new Error(`Retrieving a chapter failed with ${part.status}`);
      chapters.set(chapter.sha256, part.bytes);
    }
    for (const sha of version.manifest.pictures) {
      if (pictures.has(sha)) continue;
      const part = await client.bytes(
        "archive picture",
        `/rounds/${roundId}/pictures/${sha}`,
        authorKey,
      );
      if (part.status !== 200)
        throw new Error(`Retrieving a picture failed with ${part.status}`);
      pictures.set(sha, part.bytes);
      pictureTypes[sha] = part.type;
    }
  }
  const { feedback } = await syncFeedback(client, roundId, authorKey);
  return {
    roundId,
    name,
    state,
    synchronizedAt: new Date().toISOString(),
    versions,
    feedback,
    pictureTypes,
    chapters,
    pictures,
  };
}
