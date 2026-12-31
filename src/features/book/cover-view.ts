import type { PictureLibrary } from "../media";
import { setLiveText } from "../../shared/ui/live-text";
import { uploadFailure } from "./picture-upload-dialog";
import type { WritingSession } from "./writing-session";

export function mountCover(
  root: HTMLElement,
  session: WritingSession,
  pictures: PictureLibrary,
  scheduleSave: () => void,
) {
  const label = document.createElement("label");
  const file = document.createElement("input");
  file.type = "file";
  file.accept = "image/png,image/jpeg,image/webp";
  file.id = "book-cover";
  label.htmlFor = file.id;
  const remove = document.createElement("button");
  remove.type = "button";
  remove.textContent = "Remove cover";
  const message = document.createElement("p");
  message.setAttribute("aria-live", "polite");
  const error = document.createElement("p");
  error.setAttribute("role", "alert");
  const image = document.createElement("img");
  image.alt = "Current book cover";
  image.hidden = true;
  image.width = 108;
  root.append(label, file, remove, message, image, error);
  let busy = false;
  let disposed = false;
  let shown: string | undefined;
  function render() {
    const { book, access, conflict } = session.state;
    const cover = book.cover;
    file.disabled = remove.disabled =
      busy || access !== "editable" || !!conflict;
    remove.hidden = !cover;
    label.textContent =
      (cover ? "Change cover" : "Upload cover") +
      " (JPEG, PNG or WebP, up to 20 MiB)";
    const id = cover && "assetId" in cover ? cover.assetId : undefined;
    setLiveText(
      message,
      busy
        ? "Preparing cover…"
        : cover && "omitted" in cover
          ? "Cover file omitted: " +
            cover.omitted.name +
            ". Choose an image to replace it."
          : id
            ? "Custom cover"
            : "Default title cover",
    );
    if (shown === id) return;
    shown = id;
    image.hidden = true;
    image.removeAttribute("src");
    if (id) void display(id);
  }
  async function display(id: string) {
    try {
      const source = await pictures.display(id);
      if (disposed || shown !== id) return;
      if (!source) throw new Error("Missing cover");
      image.src = source.url;
      await image.decode();
      if (!disposed && shown === id) image.hidden = false;
    } catch (cause) {
      if (disposed || shown !== id) return;
      console.warn(
        "Cover unavailable",
        cause instanceof Error ? cause.name : "Image error",
      );
      error.textContent =
        "Cover unavailable. Choose another image or remove the cover.";
    }
  }
  file.onchange = async () => {
    const selected = file.files?.[0];
    if (!selected || file.disabled || disposed) return;
    file.value = "";
    const { id, cover } = session.state.book;
    busy = true;
    error.textContent = "";
    render();
    try {
      const asset = await pictures.add(selected, selected.name);
      if (disposed) return;
      const current = session.state.book;
      if (
        current.id !== id ||
        JSON.stringify(current.cover) !== JSON.stringify(cover) ||
        session.state.access !== "editable" ||
        session.state.conflict
      ) {
        error.textContent =
          "The book or editing control changed. Check the current cover and try again.";
        return;
      }
      session.updateCover(asset.id);
      scheduleSave();
    } catch (cause) {
      console.warn(
        "Cover upload failed",
        cause instanceof Error ? cause.name : "Image error",
      );
      error.textContent = uploadFailure(cause);
    } finally {
      busy = false;
      if (!disposed) render();
    }
  };
  remove.onclick = () => {
    error.textContent = "";
    session.updateCover(null);
    scheduleSave();
  };
  return {
    render,
    busy: () => busy,
    dispose: () => {
      disposed = true;
    },
  };
}
