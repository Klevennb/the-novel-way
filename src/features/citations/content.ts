/**
 * Citations: the model, schema and pure commands, for the book feature to
 * embed in its snapshot. Presentation lives behind `index.ts`.
 */
export {
  CITATION_DETAILS_LIMIT,
  CITATION_KINDS,
  CITATION_KIND_LABELS,
  CITATION_TEXT_LIMIT,
  WEB_ADDRESS_LIMIT,
  citationIssues,
  citationSchema,
  isLinkable,
  webAddressIssue,
} from "./citation";
export type { Citation, CitationFields, CitationKind } from "./citation";
export {
  CitationCommandError,
  applyCitationCommand,
  normalizeCitationFields,
} from "./citation-commands";
export type { CitationChange, CitationCommand } from "./citation-commands";
