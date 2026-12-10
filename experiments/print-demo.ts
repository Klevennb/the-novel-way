import {
  generatePdf,
  mountPdf,
  type PrintArtifact,
} from "../src/features/print";
import { printFixture } from "./fixtures/print";

let latest: PrintArtifact | undefined;
export const currentArtifact = () => latest;
let readViewer: (() => Promise<Uint8Array>) | undefined;
export const currentViewerBytes = () => readViewer?.();

export function mountPrintDemo(section: HTMLElement): void {
  section.innerHTML = `<h2>02 · Shared PDF pagination</h2><p>Generate locally with bundled fonts and pictures. Large fixtures measure the proposed print engine.</p>
  <button id="sample-pdf">Generate sample PDF</button><button id="large-pdf">Generate 50,000 words</button><button id="stress-pdf">Generate 150,000 words</button><button id="cancel-pdf" disabled>Cancel generation</button>
  <p id="print-result" role="status">No PDF generated.</p><button id="download-pdf" disabled>Download PDF</button>
  <div><button id="previous-page">Previous page</button><button id="next-page">Next page</button><output id="pdf-status" aria-live="polite"></output></div>
  <div class="pdf-frame"><div id="pdf-container" tabindex="0" aria-label="Generated PDF pages"></div></div>`;
  const container = section.querySelector<HTMLDivElement>("#pdf-container");
  const result = section.querySelector("#print-result");
  const status = section.querySelector("#pdf-status");
  const cancel = section.querySelector<HTMLButtonElement>("#cancel-pdf");
  const download = section.querySelector<HTMLButtonElement>("#download-pdf");
  if (!container || !result || !status || !cancel || !download)
    throw new Error("Print demo controls are missing.");
  let controller: AbortController | undefined;
  let viewer: Awaited<ReturnType<typeof mountPdf>> | undefined;
  let request = 0;
  const generate = async (words: number) => {
    controller?.abort();
    controller = new AbortController();
    const current = ++request;
    result.textContent = "Generating locally…";
    cancel.disabled = false;
    try {
      const artifact = await generatePdf(await printFixture(words), {
        signal: controller.signal,
        diagnostics: true,
      });
      if (current !== request) return;
      await viewer?.close();
      if (current !== request) return;
      const mounted = await mountPdf(
        container,
        artifact.bytes,
        (page, total) => {
          status.textContent = `Page ${page} of ${total}`;
        },
      );
      if (current !== request) {
        await mounted.close();
        return;
      }
      viewer = mounted;
      latest = artifact;
      readViewer = mounted.readBytes;
      download.disabled = false;
      result.textContent = `${artifact.totalPages} pages · ${artifact.passes} passes · ${(artifact.elapsedMs / 1000).toFixed(2)} seconds · ${artifact.bytes.byteLength.toLocaleString()} bytes. PDF tagging: ${artifact.diagnostics?.tagged ? "present; quality requires review" : "not present"}.`;
    } catch (error) {
      if (current === request)
        result.textContent =
          error instanceof Error ? error.message : "PDF generation failed.";
    } finally {
      if (current === request) cancel.disabled = true;
    }
  };
  section
    .querySelector("#sample-pdf")
    ?.addEventListener("click", () => void generate(1200));
  section
    .querySelector("#large-pdf")
    ?.addEventListener("click", () => void generate(50_000));
  section
    .querySelector("#stress-pdf")
    ?.addEventListener("click", () => void generate(150_000));
  cancel.addEventListener("click", () => controller?.abort());
  section
    .querySelector("#previous-page")
    ?.addEventListener("click", () => viewer?.previous());
  section
    .querySelector("#next-page")
    ?.addEventListener("click", () => viewer?.next());
  download.addEventListener("click", () => {
    if (!latest) return;
    const url = URL.createObjectURL(
      new Blob([latest.bytes], { type: "application/pdf" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "novel-way-fixture.pdf";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
}
