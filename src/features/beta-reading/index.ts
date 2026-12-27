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
export type { BetaReadingPorts, BetaReadingView } from "./beta-reading-view";
export {
  activationSchema,
  keyReplacedSchema,
  secretSchema,
  serviceErrorSchema,
  sharedBookSchema,
} from "./sharing-contract";
export type { ServiceError, SharedBook } from "./sharing-contract";
export type {
  Answer,
  BookBinding,
  SharingService,
  SharingStore,
  StoredInstallation,
} from "./sharing-ports";
export { SharingAccess } from "./sharing-access";
export type { SharingBook } from "./sharing-access";
