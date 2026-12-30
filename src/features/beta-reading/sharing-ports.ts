import type {
  Applicant,
  Decision,
  PendingRequest,
  RequestStatus,
} from "./access-request-contract";
import type {
  CreateRoundRequest,
  DeadlineChange,
  EnableBookRequest,
  GeneralChange,
  GeneralOffer,
  GeneralSummary,
  Invitation,
  ReaderAccess,
  RecoverBookRequest,
  ReopenRequest,
  RoundRecord,
  RoundUpload,
  ServiceError,
  SharedBook,
  SharedRound,
} from "./sharing-contract";

/**
 * This browser's activation. `pending` means the redemption was sent but its
 * answer has not been seen; the credential is kept so a retry or reload can
 * finish it without spending another code.
 */
export interface StoredInstallation {
  credential: string;
  state: "pending" | "active";
  activatedAt?: string;
}

/**
 * One library entry's control of a shared book, keyed by the entry and the
 * book's portable identity. It belongs to the entry, so independent copies
 * never share it, and a different book restored into the entry does not
 * inherit or overwrite it. The recovery key is not stored: only this
 * browser's grant.
 */
export interface BookBinding {
  entryId: string;
  portableBookId: string;
  bookId: string;
  grant: string;
  source: "enabled" | "recovered";
  state: "pending" | "active";
  /** The author has downloaded the current recovery key. */
  keySaved: boolean;
}

/** Credentials kept apart from books, so no backup, transfer or diagnostic holds them. */
export interface SharingStore {
  installation(): Promise<StoredInstallation | undefined>;
  saveInstallation(installation: StoredInstallation): Promise<void>;
  clearInstallation(): Promise<void>;
  binding(
    entryId: string,
    portableBookId: string,
  ): Promise<BookBinding | undefined>;
  /** Store a new binding only if the entry has none; false when it already has one. */
  claimBinding(binding: BookBinding): Promise<boolean>;
  saveBinding(binding: BookBinding): Promise<void>;
  /** Remove the binding only if it is still for this service book. */
  releaseBinding(binding: BookBinding): Promise<void>;
}

export type Answer<T> =
  { ok: true; value: T } | { ok: false; error: ServiceError };

/** One link, with no way to select a different book, round or reader. */
export interface PersonalReadingService {
  open(): Promise<Answer<ReaderAccess>>;
  part(sha256: string): Promise<Answer<Uint8Array>>;
}

/** A general invitation is never a credential for reading the book. */
export interface GeneralInvitationService {
  inspect(): Promise<Answer<GeneralOffer>>;
  apply(credential: string, details: Applicant): Promise<Answer<RequestStatus>>;
  status(credential: string): Promise<Answer<RequestStatus>>;
  join(
    credential: string,
    displayName: string,
  ): Promise<Answer<{ roundId: string }>>;
  reading(credential: string): PersonalReadingService;
}

export interface GeneralReaderStore {
  find(roundId: string): Promise<string | undefined>;
  /** Reserve one credential for this browser and round, even across tabs. */
  claim(roundId: string, credential: string): Promise<string>;
}

/** The sharing service. Network failures and malformed answers are `unavailable`. */
export interface SharingService {
  readonly url: string;
  redeem(
    code: string,
    installation: string,
  ): Promise<Answer<{ activatedAt: string }>>;
  installation(credential: string): Promise<Answer<{ activatedAt: string }>>;
  enable(
    credential: string,
    request: EnableBookRequest,
  ): Promise<Answer<SharedBook>>;
  book(grant: string, bookId: string): Promise<Answer<SharedBook>>;
  recover(
    bookId: string,
    request: RecoverBookRequest,
  ): Promise<Answer<SharedBook>>;
  replaceKey(
    grant: string,
    bookId: string,
    recoveryKey: string,
  ): Promise<Answer<{ replacedAt: string }>>;
  rounds: RoundService;
}

/** Where a round lives on the service, and the grant that controls its book. */
export interface RoundAddress {
  grant: string;
  bookId: string;
  roundId: string;
}

/** A book's rounds on the sharing service, all authorized by a book grant. */
export interface RoundService {
  requests(at: RoundAddress): Promise<Answer<PendingRequest[]>>;
  decide(at: RoundAddress, decision: Decision): Promise<Answer<Decision>>;
  general(
    at: RoundAddress,
    request: GeneralChange,
  ): Promise<Answer<GeneralSummary>>;
  invite(
    at: RoundAddress,
    request: Invitation,
  ): Promise<Answer<Pick<Invitation, "readerId" | "name">>>;
  create(
    at: RoundAddress,
    request: CreateRoundRequest,
  ): Promise<Answer<RoundUpload>>;
  putPart(
    at: RoundAddress,
    part: { sha256: string; mediaType: string; body: Uint8Array },
  ): Promise<Answer<{ stored: string }>>;
  publish(at: RoundAddress): Promise<Answer<{ round: SharedRound }>>;
  close(at: RoundAddress): Promise<Answer<{ round: SharedRound }>>;
  changeDeadline(
    at: RoundAddress,
    request: DeadlineChange,
  ): Promise<Answer<{ round: SharedRound }>>;
  reopen(
    at: RoundAddress,
    request: ReopenRequest,
  ): Promise<Answer<{ round: SharedRound }>>;
  discard(at: RoundAddress): Promise<Answer<{ discarded: string }>>;
  record(at: RoundAddress): Promise<Answer<RoundRecord>>;
  part(at: RoundAddress, sha256: string): Promise<Answer<Uint8Array>>;
}
