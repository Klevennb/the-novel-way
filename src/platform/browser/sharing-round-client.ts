import {
  decisionSchema,
  pendingRequestsSchema,
  generalSummarySchema,
  namedReaderSchema,
  partStoredSchema,
  roundAnswerSchema,
  roundDiscardedSchema,
  roundRecordSchema,
  roundUploadSchema,
  type RoundAddress,
  type RoundService,
} from "../../features/beta-reading";
import type { ServiceTransport } from "./sharing-client";

/** A picture can take a while to send on a slow connection. */
export const PART_TIMEOUT_MS = 120_000;

const roundPath = ({ bookId, roundId }: RoundAddress) =>
  `v1/books/${bookId}/rounds/${roundId}`;

/** A book's rounds over HTTPS, each call authorized by the book's grant. */
export class HttpRoundService implements RoundService {
  constructor(private readonly transport: ServiceTransport) {}

  requests(at: RoundAddress) {
    return this.transport.call(
      "GET",
      `${roundPath(at)}/requests`,
      pendingRequestsSchema,
      { credential: at.grant },
    );
  }

  decide(at: RoundAddress, decision: Parameters<RoundService["decide"]>[1]) {
    return this.transport.call(
      "PUT",
      `${roundPath(at)}/requests`,
      decisionSchema,
      {
        credential: at.grant,
        body: decision,
      },
    );
  }

  general(at: RoundAddress, request: Parameters<RoundService["general"]>[1]) {
    return this.transport.call(
      "PUT",
      `${roundPath(at)}/general`,
      generalSummarySchema,
      {
        credential: at.grant,
        body: request,
      },
    );
  }

  invite(at: RoundAddress, request: Parameters<RoundService["invite"]>[1]) {
    return this.transport.call(
      "POST",
      `${roundPath(at)}/readers`,
      namedReaderSchema,
      {
        credential: at.grant,
        body: request,
      },
    );
  }

  create(at: RoundAddress, request: Parameters<RoundService["create"]>[1]) {
    return this.transport.call("PUT", roundPath(at), roundUploadSchema, {
      credential: at.grant,
      body: request,
    });
  }
  putPart(at: RoundAddress, part: Parameters<RoundService["putPart"]>[1]) {
    return this.transport.call(
      "PUT",
      `${roundPath(at)}/parts/${part.sha256}`,
      partStoredSchema,
      {
        credential: at.grant,
        bytes: { mediaType: part.mediaType, body: part.body },
        timeoutMs: PART_TIMEOUT_MS,
      },
    );
  }
  publish(at: RoundAddress) {
    return this.transport.call(
      "POST",
      `${roundPath(at)}/publication`,
      roundAnswerSchema,
      { credential: at.grant },
    );
  }
  close(at: RoundAddress) {
    return this.transport.call(
      "POST",
      `${roundPath(at)}/closure`,
      roundAnswerSchema,
      { credential: at.grant },
    );
  }
  changeDeadline(
    at: RoundAddress,
    request: Parameters<RoundService["changeDeadline"]>[1],
  ) {
    return this.transport.call(
      "PUT",
      `${roundPath(at)}/deadline`,
      roundAnswerSchema,
      { credential: at.grant, body: request },
    );
  }
  reopen(at: RoundAddress, request: Parameters<RoundService["reopen"]>[1]) {
    return this.transport.call(
      "POST",
      `${roundPath(at)}/reopening`,
      roundAnswerSchema,
      { credential: at.grant, body: request },
    );
  }
  discard(at: RoundAddress) {
    return this.transport.call("DELETE", roundPath(at), roundDiscardedSchema, {
      credential: at.grant,
    });
  }
  record(at: RoundAddress) {
    return this.transport.call("GET", roundPath(at), roundRecordSchema, {
      credential: at.grant,
    });
  }
  part(at: RoundAddress, sha256: string) {
    return this.transport.bytes(`${roundPath(at)}/parts/${sha256}`, {
      credential: at.grant,
      timeoutMs: PART_TIMEOUT_MS,
    });
  }
}
