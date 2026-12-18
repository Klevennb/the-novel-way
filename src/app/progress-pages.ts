import {
  generatePdf,
  PRINT_COALESCE_MS,
  PrintService,
  PrintWorkspace,
} from "../features/print";
import type { PrintPagesPorts } from "../features/progress";
import {
  BrowserPrintLayoutStore,
  BrowserPrintPictures,
} from "../platform/browser/print-store";

/**
 * Print page counting for the progress page: the same service, workspace
 * and worker renderer as printing and fixed-page reading, so the counts are
 * those of the PDF itself. It only reads the book and layout. Loaded on
 * demand so the PDF code never delays the word report.
 */
export function startPrintPages(
  load: () => Promise<unknown>,
  entryId?: string,
): PrintPagesPorts {
  const layouts = new BrowserPrintLayoutStore(undefined, entryId);
  const pictures = new BrowserPrintPictures();
  const service = new PrintService(
    generatePdf,
    {
      set: (run, delay) => setTimeout(run, delay),
      clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
    },
    () => new Date().toISOString(),
  );
  const workspace = new PrintWorkspace({ load, layouts, pictures, service });
  let first = true;
  return {
    snapshot: () => service.snapshot(),
    subscribe: (listener) => service.subscribe(listener),
    refresh() {
      // The layout lives outside the book, so re-read it on every refresh:
      // a change made on the print page must mark these counts out of date.
      const delay = first ? 0 : PRINT_COALESCE_MS;
      first = false;
      return workspace.refresh(delay, true);
    },
    retry() {
      service.retry();
      return workspace.refresh(0, true);
    },
    dispose() {
      service.dispose();
      layouts.close();
      pictures.close();
    },
  };
}
