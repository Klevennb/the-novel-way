import { openEditor } from "../src/features/manuscript";
import { manuscriptFixture, noteFixture } from "./fixtures/manuscript";
import "./style.css";
import "prosemirror-view/style/prosemirror.css";
import "pdfjs-dist/web/pdf_viewer.css";
import {
  BrowserBookRepository,
  type RepositoryOptions,
} from "../src/platform/browser/book-repository";
import { storageFixture } from "./fixtures/storage";
import {
  generatePdf as generate,
  openPdf,
  type GenerateOptions,
} from "../src/features/print";
import { notesFixture, printFixture, sha256 } from "./fixtures/print";
import {
  currentArtifact,
  currentViewerBytes,
  mountPrintDemo,
} from "./print-demo";
import { mountStorageDemo } from "./storage-demo";

/** Experiments always read text and links back from the PDF. */
const generatePdf = (input: unknown, options: GenerateOptions = {}) =>
  generate(input, { ...options, diagnostics: true });

export const experiments = {
  openEditor,
  manuscriptFixture,
  noteFixture,
  storageFixture,
  createRepository: (name: string, options?: RepositoryOptions) =>
    new BrowserBookRepository(name, options),
  printFixture,
  notesFixture,
  sha256,
  generatePdf,
  openPdf,
  currentArtifact,
  currentViewerBytes,
  generateFixture: async (words: number) =>
    generatePdf(await printFixture(words)),
};
declare global {
  interface Window {
    experiments: typeof experiments;
  }
}
window.experiments = experiments;

const app = document.querySelector<HTMLElement>("#app");
if (!app) throw new Error("Experiment mount is missing.");
const writingLink = document.createElement("a");
writingLink.href = "/";
writingLink.textContent = "Open the writing app";
document.body.prepend(writingLink);
app.innerHTML = `<header><p>THE NOVEL WAY · PHASE 0</p><h1>Content preservation experiments</h1><p>Fixture data only. This is a technical demonstration, not the writing application.</p></header>
<section><h2>01 · Editor fidelity</h2><p>Edit the fixture and inspect its canonical content and private note anchors.</p><div id="editor"></div><button id="undo">Undo</button> <button id="redo">Redo</button><pre id="editor-result" aria-live="polite"></pre></section>
<section id="print"><h2>02 · Shared PDF pagination</h2></section>
<section id="storage"><h2>03 · Transactional storage</h2></section>`;
const print = document.querySelector<HTMLElement>("#print");
if (print) mountPrintDemo(print);
const storage = document.querySelector<HTMLElement>("#storage");
if (storage) mountStorageDemo(storage);

const opened = openEditor(manuscriptFixture, noteFixture);
if (opened.kind === "editable") {
  const output = document.querySelector("#editor-result");
  const editor = document.querySelector<HTMLElement>("#editor");
  const refresh = () => {
    if (output)
      output.textContent = JSON.stringify(opened.session.read(), null, 2);
  };
  if (editor) opened.session.mount(editor, refresh);
  document
    .querySelector("#undo")
    ?.addEventListener("click", () => opened.session.undo());
  document
    .querySelector("#redo")
    ?.addEventListener("click", () => opened.session.redo());
  refresh();
}
