import {
  mountStartingBookForm,
  type StartingBookFormPorts,
} from "./starting-book-form";

export type { OnboardingDraft } from "./starting-book-form";
export type OnboardingPorts = StartingBookFormPorts & {
  allowRestore?: boolean;
};

export function mountOnboardingView(root: HTMLElement, ports: OnboardingPorts) {
  root.innerHTML = `<header><p>THE NOVEL WAY</p><h1>Begin your book</h1></header>
    <section><p>Your book lives in this browser on this device. Clearing browser data can remove it. Download full book backups regularly and keep them somewhere safe. There is no online copy.</p>
    ${ports.allowRestore === false ? "" : `<p>Already have a book? Use Choose full backup below to preview and restore a .novelway file, or Import JSON to continue a book transfer from another computer (pictures not included).</p>`}</section>`;
  const section = root.querySelector("section");
  if (!section) throw new Error("Missing onboarding section.");
  mountStartingBookForm(
    section,
    {
      idPrefix: "book",
      titleLabel: "Book title",
      authorLabel: "Author name (optional)",
      submit: "Create book",
      failure:
        "Could not create the book. Your setup is retained here. Check browser storage and try again. Existing writing will be preserved.",
    },
    ports,
  );
}
