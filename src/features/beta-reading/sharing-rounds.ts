import type { ReaderChapter } from "../reader";
import type { Decision, PendingRequest } from "./access-request-contract";
import type { PreparedRound } from "./prepared-round";
import {
  publishedRound,
  verifiedChapter,
  verifiedPart,
} from "./published-copy";
import type { UploadPlan } from "./round-upload";
import type {
  DeadlineChange,
  GeneralChange,
  GeneralSummary,
  Invitation,
  ReopenRequest,
  RoundRecord,
  SharedRound,
} from "./sharing-contract";
import type { SharingBook } from "./sharing-access";
import type {
  Answer,
  RoundAddress,
  SharingService,
  SharingStore,
} from "./sharing-ports";

export interface PublishRequest {
  /** Chosen once per confirmed copy, so a retry finishes the same round. */
  roundId: string;
  name: string;
  plan: UploadPlan;
  /** The confirmed deadline, or null for a round that stays open until closed. */
  closesAt: string | null;
}
/** How much of the copy has reached the service. */
export type PublishProgress = (sent: number, total: number) => void;

export interface PublishedCopy {
  record: RoundRecord;
  round: PreparedRound;
}

const ok = <T>(value: T): Answer<T> => ({ ok: true, value });
const noAccess = { ok: false, error: "no-access" } as const;
const isPublished = (round: SharedRound) =>
  round.state === "open" || round.state === "closed";
/** A lost answer after the last part can leave one part unrecorded; retry once. */
const PUBLISH_ATTEMPTS = 2;

/**
 * A shared book's rounds, from this browser. Every call uses the book's
 * grant; without an active binding nothing is sent.
 */
export class SharingRounds {
  constructor(
    private readonly store: SharingStore,
    private readonly service: SharingService,
  ) {}

  async #address(
    book: SharingBook,
    roundId: string,
  ): Promise<RoundAddress | undefined> {
    const binding = await this.store.binding(book.entryId, book.portableBookId);
    if (binding?.state !== "active") return undefined;
    return { grant: binding.grant, bookId: binding.bookId, roundId };
  }

  /**
   * Upload the confirmed copy and publish it. The round is created first,
   * invisible to readers, and opens only once every part has arrived.
   * Repeating with the same request, after a failure or a lost answer, sends
   * only what is still missing and never creates a second round.
   */
  async publish(
    book: SharingBook,
    request: PublishRequest,
    progress: PublishProgress = () => undefined,
  ): Promise<Answer<SharedRound>> {
    const at = await this.#address(book, request.roundId);
    if (!at) return noAccess;
    for (let attempt = 1; ; attempt++) {
      const created = await this.service.rounds.create(at, {
        name: request.name,
        manifest: request.plan.manifest,
        closesAt: request.closesAt,
      });
      if (!created.ok) return created;
      const { round, missing } = created.value;
      if (isPublished(round)) return ok(round);
      const sent = await this.#send(at, request.plan, missing, progress);
      if (!sent.ok) return sent;
      const published = await this.service.rounds.publish(at);
      if (published.ok) return ok(published.value.round);
      if (published.error !== "parts-missing" || attempt >= PUBLISH_ATTEMPTS)
        return published;
    }
  }

  async #send(
    at: RoundAddress,
    plan: UploadPlan,
    missing: readonly string[],
    progress: PublishProgress,
  ): Promise<Answer<void>> {
    progress(0, missing.length);
    for (const [index, sha256] of missing.entries()) {
      const part = plan.parts.get(sha256);
      // The service names a part this copy does not have: not our manifest.
      if (!part) return { ok: false, error: "round-exists" };
      const stored = await this.service.rounds.putPart(at, part);
      if (!stored.ok) return stored;
      progress(index + 1, missing.length);
    }
    return ok(undefined);
  }

  async requests(
    book: SharingBook,
    roundId: string,
  ): Promise<Answer<PendingRequest[]>> {
    const at = await this.#address(book, roundId);
    return at ? this.service.rounds.requests(at) : noAccess;
  }

  async decide(
    book: SharingBook,
    roundId: string,
    decision: Decision,
  ): Promise<Answer<void>> {
    const at = await this.#address(book, roundId);
    if (!at) return noAccess;
    const answer = await this.service.rounds.decide(at, decision);
    if (!answer.ok) return answer;
    if (
      answer.value.requestId !== decision.requestId ||
      answer.value.decision !== decision.decision
    )
      return { ok: false, error: "unavailable" };
    return ok(undefined);
  }

  async general(
    book: SharingBook,
    roundId: string,
    change: GeneralChange,
  ): Promise<Answer<GeneralSummary>> {
    const at = await this.#address(book, roundId);
    if (!at) return noAccess;
    return this.service.rounds.general(at, change);
  }

  async invite(
    book: SharingBook,
    roundId: string,
    invitation: Invitation,
  ): Promise<Answer<void>> {
    const at = await this.#address(book, roundId);
    if (!at) return noAccess;
    const answer = await this.service.rounds.invite(at, invitation);
    if (!answer.ok) return answer;
    if (
      answer.value.readerId !== invitation.readerId ||
      answer.value.name !== invitation.name
    )
      return { ok: false, error: "unavailable" };
    return ok(undefined);
  }

  /** Close an open round: readers lose access, the author keeps the record. */
  async close(
    book: SharingBook,
    roundId: string,
  ): Promise<Answer<SharedRound>> {
    const at = await this.#address(book, roundId);
    if (!at) return noAccess;
    const closed = await this.service.rounds.close(at);
    return closed.ok ? ok(closed.value.round) : closed;
  }

  /** Set, move or remove an open round's deadline, from the one the author saw. */
  async changeDeadline(
    book: SharingBook,
    roundId: string,
    change: DeadlineChange,
  ): Promise<Answer<SharedRound>> {
    const at = await this.#address(book, roundId);
    if (!at) return noAccess;
    const changed = await this.service.rounds.changeDeadline(at, change);
    return changed.ok ? ok(changed.value.round) : changed;
  }

  /** Reopen the closure the author saw, keeping invitations and the copy. */
  async reopen(
    book: SharingBook,
    roundId: string,
    request: ReopenRequest,
  ): Promise<Answer<SharedRound>> {
    const at = await this.#address(book, roundId);
    if (!at) return noAccess;
    const reopened = await this.service.rounds.reopen(at, request);
    return reopened.ok ? ok(reopened.value.round) : reopened;
  }

  /** Remove a round that was never published. A round already gone counts as done. */
  async discard(book: SharingBook, roundId: string): Promise<Answer<void>> {
    const at = await this.#address(book, roundId);
    if (!at) return noAccess;
    const discarded = await this.service.rounds.discard(at);
    if (discarded.ok || discarded.error === "no-round") return ok(undefined);
    return discarded;
  }

  /**
   * The copy as the service holds it, checked part by part against the
   * confirmed manifest. A part that is damaged or does not match is refused.
   */
  async copy(
    book: SharingBook,
    roundId: string,
  ): Promise<Answer<PublishedCopy>> {
    const at = await this.#address(book, roundId);
    if (!at) return noAccess;
    const record = await this.service.rounds.record(at);
    if (!record.ok) return record;
    const pictures = new Set(
      record.value.manifest.pictures.map((picture) => picture.assetId),
    );
    const chapters: ReaderChapter[] = [];
    for (const entry of record.value.manifest.chapters) {
      const part = await this.service.rounds.part(at, entry.sha256);
      const chapter = await verifiedChapter(part, entry, pictures);
      if (!chapter.ok) return chapter;
      chapters.push(chapter.value);
    }
    return ok({
      record: record.value,
      round: publishedRound(record.value, chapters),
    });
  }

  /** One stored picture's bytes, checked against its hash. */
  async picture(
    book: SharingBook,
    roundId: string,
    sha256: string,
  ): Promise<Answer<Uint8Array>> {
    const at = await this.#address(book, roundId);
    if (!at) return noAccess;
    const part = await this.service.rounds.part(at, sha256);
    return verifiedPart(part, sha256);
  }
}
