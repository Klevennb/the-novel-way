/**
 * The print layout contract without the PDF renderer, for features that only
 * store or carry a layout (such as backups). Import the full feature from
 * `index.ts` to generate PDFs.
 */
export {
  frontMatterSchema,
  noFrontMatter,
  copyPrintLayout,
  defaultPrintLayout,
  openPrintLayout,
  printLayoutSchema,
} from "./print-layout";
export type {
  FrontMatter,
  OpenedPrintLayout,
  PrintLayout,
  PrintLayoutStore,
} from "./print-layout";

export {
  chapterDestination,
  blockDestination,
  markerDestination,
  noteDestination,
} from "./print-destinations";
