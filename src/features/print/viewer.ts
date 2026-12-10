import {
  EventBus,
  PDFLinkService,
  PDFViewer,
} from "pdfjs-dist/web/pdf_viewer.mjs";
import { openPdf } from "./pdf-reader";

/** Show PDF pages; the presenting page imports "pdfjs-dist/web/pdf_viewer.css". */
export async function mountPdf(
  container: HTMLDivElement,
  bytes: Uint8Array<ArrayBuffer>,
  report: (page: number, total: number) => void,
) {
  const reader = await openPdf(bytes);
  const eventBus = new EventBus();
  const linkService = new PDFLinkService({ eventBus });
  const pages = document.createElement("div");
  pages.className = "pdfViewer";
  container.replaceChildren(pages);
  const viewer = new PDFViewer({
    container,
    viewer: pages,
    eventBus,
    linkService,
    textLayerMode: 1,
    annotationMode: 2,
  });
  linkService.setViewer(viewer);
  linkService.setDocument(reader.document);
  const update = () =>
    report(viewer.currentPageNumber, reader.document.numPages);
  const ready = () => {
    viewer.currentScaleValue = "page-fit";
    update();
  };
  eventBus.on("pagesinit", ready);
  eventBus.on("pagechanging", update);
  viewer.setDocument(reader.document);
  return {
    readBytes: () => reader.document.getData(),
    next: () => {
      if (viewer.currentPageNumber < reader.document.numPages)
        viewer.currentPageNumber++;
    },
    previous: () => {
      if (viewer.currentPageNumber > 1) viewer.currentPageNumber--;
    },
    close: async () => {
      eventBus.off("pagesinit", ready);
      eventBus.off("pagechanging", update);
      viewer.setDocument(null);
      linkService.setDocument(null);
      container.replaceChildren();
      await reader.close();
    },
  };
}
