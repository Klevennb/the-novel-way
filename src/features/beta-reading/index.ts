/**
 * Beta reading: preparing a round locally, and an author's access to the
 * optional sharing service. Nothing here contacts the service unless the app
 * provides one.
 */
export {
  chapterRange,
  NO_CHAPTERS,
  resolveSelection,
  WHOLE_MANUSCRIPT,
  withChapters,
  withoutChapter,
} from "./round-selection";
export type { ResolvedSelection, RoundSelection } from "./round-selection";
export {
  chapterMarkers,
  prepareRound,
  ROUND_DEFAULTS,
  ROUND_NAME_MAX_LENGTH,
  roundNameProblem,
  roundSource,
  roundSummary,
  selectRound,
} from "./prepared-round";
export type {
  PreparedChapter,
  PreparedRound,
  RoundDraft,
  RoundSource,
  RoundSummary,
} from "./prepared-round";
export { mountBetaReadingView } from "./beta-reading-view";
export { mountPersonalReader, readingKey } from "./personal-reader-view";
export { mountGeneralReader } from "./general-reader-view";
export {
  decisionSchema,
  pendingRequestsSchema,
  requestStatusSchema,
} from "./access-request-contract";
export type { BetaReadingPorts, BetaReadingView } from "./beta-reading-view";
export {
  activationSchema,
  admissionSchema,
  generalOfferSchema,
  generalSummarySchema,
  keyReplacedSchema,
  namedReaderSchema,
  readerAccessSchema,
  partStoredSchema,
  roundAnswerSchema,
  roundDiscardedSchema,
  roundRecordSchema,
  roundUploadSchema,
  secretSchema,
  serviceErrorSchema,
  sharedBookSchema,
} from "./sharing-contract";
export type {
  ReaderAccess,
  RoundRecord,
  ServiceError,
  SharedBook,
  SharedRound,
  VersionManifest,
} from "./sharing-contract";
export type {
  Answer,
  GeneralInvitationService,
  GeneralReaderStore,
  PersonalReadingService,
  BookBinding,
  RoundAddress,
  RoundService,
  SharingService,
  SharingStore,
  StoredInstallation,
} from "./sharing-ports";
export { SharingAccess } from "./sharing-access";
export type { SharingBook } from "./sharing-access";
export { planUpload } from "./round-upload";
export type {
  PictureFiles,
  PlanResult,
  SharedPictureFile,
  UploadPlan,
} from "./round-upload";
export { SharingRounds } from "./sharing-rounds";
export type { PublishedCopy, PublishRequest } from "./sharing-rounds";
