import {
  EventBus,
  GenericL10n,
  PDFLinkService,
  PDFViewer,
} from "pdfjs-dist/web/pdf_viewer.mjs";
import { openPdf } from "./pdf-reader";

const PDF_STARTUP_TIMEOUT_MS = 30_000;

/** Show PDF pages; the presenting page imports "pdfjs-dist/web/pdf_viewer.css". */
export async function mountPdf(
  container: HTMLDivElement,
  bytes: Uint8Array<ArrayBuffer>,
  report: (page: number, total: number) => void,
  initial?: { page: number; width?: boolean },
  signal?: AbortSignal,
) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener("abort", abort, { once: true });
  if (signal?.aborted) controller.abort();
  let startupTimer: ReturnType<typeof setTimeout> | undefined;
  let reader: Awaited<ReturnType<typeof openPdf>> | undefined;
  let l10n: GenericL10n | undefined;
  try {
    startupTimer = setTimeout(
      () =>
        controller.abort(
          new Error("PDF pages took too long to load. Retry PDF."),
        ),
      PDF_STARTUP_TIMEOUT_MS,
    );
    controller.signal.throwIfAborted();
    // openPdf handles cancellation and waits for its worker to terminate.
    // Racing it here can return before cleanup, or lose the opened reader.
    const opened = await openPdf(bytes, controller.signal);
    reader = opened;
    controller.signal.throwIfAborted();
    const startupFailure = new Promise<never>((_resolve, reject) => {
      controller.signal.addEventListener(
        "abort",
        () => reject(controller.signal.reason),
        { once: true },
      );
    });
    // PDFViewer catches first-page errors internally; check it explicitly so
    // corrupt pages reach the caller instead of waiting forever for pagesinit.
    await Promise.race([opened.document.getPage(1), startupFailure]);
    controller.signal.throwIfAborted();
    const eventBus = new EventBus();
    // PDF.js would create this itself and never release it: its observer on
    // the long-lived container retained every earlier viewer's message bundle.
    // The bundled English fallback is the same one PDF.js uses by default.
    const localization = new GenericL10n(undefined);
    l10n = localization;
    const linkService = new PDFLinkService({ eventBus });
    const pages = document.createElement("div");
    pages.className = "pdfViewer";
    container.replaceChildren(pages);
    // PDF.js 6.5 runtime accepts abortSignal; its declaration omits it.
    const lifecycle = { abortSignal: controller.signal };
    const viewer = new PDFViewer({
      ...lifecycle,
      container,
      viewer: pages,
      eventBus,
      linkService,
      textLayerMode: 1,
      annotationMode: 2,
      l10n: localization,
    });
    // An explicit l10n is not applied automatically; keep page landmarks.
    void localization.translate(container);
    linkService.setViewer(viewer);
    linkService.setDocument(opened.document);
    const update = () =>
      report(viewer.currentPageNumber, opened.document.numPages);
    let initialized: () => void = () => {};
    const initializedPromise = new Promise<void>((resolve) => {
      initialized = resolve;
    });
    const ready = () => {
      viewer.currentScaleValue = initial?.width ? "page-width" : "page-fit";
      if (initial) viewer.currentPageNumber = initial.page;
      update();
      initialized();
    };
    eventBus.on("pagesinit", ready);
    eventBus.on("pagechanging", update);
    viewer.setDocument(opened.document);
    await Promise.race([initializedPromise, startupFailure]);
    clearTimeout(startupTimer);
    return {
      go: (page: number) => {
        viewer.currentPageNumber = page;
      },
      fitWidth: () => {
        viewer.currentScaleValue = "page-width";
      },
      zoom: (factor: number) => {
        viewer.currentScale = Math.max(
          0.25,
          Math.min(4, viewer.currentScale * factor),
        );
      },
      destinationPages: async (ids: readonly string[]) => {
        const destinations = Object.fromEntries(
          await Promise.all(
            ids.map(
              async (id) =>
                [id, await opened.document.getDestination(id)] as const,
            ),
          ),
        );
        const entries = await Promise.all(
          Object.entries(destinations).map(async ([id, dest]) => {
            if (!dest) return [id, 0] as const;
            const ref: unknown = dest[0];
            const page =
              typeof ref === "number"
                ? ref
                : typeof ref === "object" &&
                    ref !== null &&
                    "num" in ref &&
                    "gen" in ref &&
                    typeof ref.num === "number" &&
                    typeof ref.gen === "number"
                  ? await opened.document.getPageIndex({
                      num: ref.num,
                      gen: ref.gen,
                    })
                  : 0;
            return [id, page + 1] as const;
          }),
        );
        return new Map(entries.filter(([, page]) => page > 0));
      },
      readBytes: () => opened.document.getData(),
      next: () => {
        if (viewer.currentPageNumber < opened.document.numPages)
          viewer.currentPageNumber++;
      },
      previous: () => {
        if (viewer.currentPageNumber > 1) viewer.currentPageNumber--;
      },
      close: async () => {
        signal?.removeEventListener("abort", abort);
        controller.abort();
        eventBus.off("pagesinit", ready);
        eventBus.off("pagechanging", update);
        viewer.setDocument(null);
        linkService.setDocument(null);
        container.replaceChildren();
        await localization.destroy();
        await opened.close();
      },
    };
  } catch (error) {
    clearTimeout(startupTimer);
    signal?.removeEventListener("abort", abort);
    controller.abort();
    container.replaceChildren();
    await l10n?.destroy();
    await reader?.close();
    throw error;
  }
}
