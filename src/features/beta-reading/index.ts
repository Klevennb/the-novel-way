/** Beta reading: preparing a round locally. Nothing here uploads data. */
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
