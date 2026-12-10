/**
 * The print layout contract without the PDF renderer, for features that only
 * store or carry a layout (such as backups). Import the full feature from
 * `index.ts` to generate PDFs.
 */
export {
  copyPrintLayout,
  defaultPrintLayout,
  openPrintLayout,
  printLayoutSchema,
} from "./print-layout";
export type {
  OpenedPrintLayout,
  PrintLayout,
  PrintLayoutStore,
} from "./print-layout";
