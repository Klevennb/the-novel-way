import { previewNovel, type ImportPorts } from "./novel-import";

export function mountNovelImport(
  trigger: HTMLButtonElement,
  dialog: HTMLDialogElement,
  ports: ImportPorts,
  added: () => void,
) {
  const file = dialog.querySelector("input");
  const cancel = dialog.querySelector("button");
  const preview = dialog.querySelector("div");
  if (!file || !cancel || !preview)
    throw new Error("Missing import dialog elements");
  let attempt = 0;
  let saving = false;
  trigger.onclick = () => dialog.showModal();
  cancel.onclick = () => dialog.close();
  dialog.oncancel = (event) => {
    if (saving) event.preventDefault();
  };
  dialog.onclose = () => {
    attempt++;
    file.value = "";
    preview.replaceChildren();
  };
  file.onchange = async () => {
    const token = ++attempt;
    const selected = file.files?.[0];
    if (!selected) return;
    preview.textContent = "Checking file…";
    try {
      const novel = await previewNovel(selected, ports);
      if (token !== attempt || !dialog.open) return;
      renderPreview(preview, novel, async () => {
        saving = file.disabled = cancel.disabled = true;
        preview.textContent = "Adding novel…";
        try {
          await novel.add();
        } catch (error) {
          console.error(
            "Import failed",
            error instanceof Error ? error.name : "Storage error",
          );
          preview.textContent =
            "Could not add the novel. Check available space, library changes or conflicting pictures, then choose the file again. Existing novels are unchanged.";
          file.value = "";
          return;
        } finally {
          saving = file.disabled = cancel.disabled = false;
        }

        dialog.close();
        added();
      });
    } catch (error) {
      if (token !== attempt) return;
      console.warn(
        "Preview failed",
        error instanceof Error ? error.name : "Invalid file",
      );
      preview.textContent =
        "Could not preview this file. Choose a complete, supported backup or JSON transfer. Existing novels are unchanged.";
      file.value = "";
    }
  };
}

function renderPreview(
  preview: HTMLElement,
  novel: Awaited<ReturnType<typeof previewNovel>>,
  save: () => Promise<void>,
) {
  const heading = document.createElement("h3");
  heading.textContent = novel.title;
  preview.replaceChildren(heading);
  for (const line of ["Book ID: " + novel.bookId, ...novel.details]) {
    const p = document.createElement("p");
    p.textContent = line;
    preview.append(p);
  }
  for (const match of novel.matches) {
    const p = document.createElement("p");
    p.textContent = match.title + " ";
    if (match.availability === "available") {
      const link = document.createElement("a");
      link.href = "/writing.html?entry=" + encodeURIComponent(match.id);
      link.textContent = "Open existing novel";
      link.setAttribute("aria-label", "Open existing novel — " + match.title);
      p.append(link);
    }
    if (match.availability === "trashed") {
      // Opening a trashed novel requires an explicit restoration first.
      const link = document.createElement("a");
      link.href = "/trash.html";
      link.textContent = "Restore it from Trash";
      link.setAttribute("aria-label", "Restore from Trash — " + match.title);
      p.append("is in Trash. ", link);
    }
    preview.append(p);
  }
  const add = document.createElement("button");
  add.textContent = novel.matches.length
    ? "Import as a separate copy"
    : "Add novel";
  preview.append(add);

  add.onclick = save;
}
