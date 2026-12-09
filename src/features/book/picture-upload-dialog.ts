import type { PictureBlock } from "../manuscript";
import { PictureRejectedError, type AssetMetadata } from "../media";

/** What the author entered for a new or replacement picture file. */
export interface PictureChoice {
  file: File;
  alt: string;
  decorative: boolean;
  caption: string;
  width: PictureBlock["width"];
}
type Described = Omit<PictureChoice, "file">;

export const pictureUploadMarkup = `<dialog data-upload aria-labelledby="upload-title"><h2 id="upload-title">Add picture</h2><form method="dialog">
<label for="picture-file">Picture file (JPEG, PNG or WebP)</label><input id="picture-file" type="file" accept="image/jpeg,image/png,image/webp">
<label for="upload-alt">Alt text (describe the picture for readers who cannot see it)</label><input id="upload-alt" type="text">
<label><input id="upload-decorative" type="checkbox"> Decorative picture: no alt text is needed</label>
<label for="upload-caption">Caption (optional, counted as manuscript words)</label><input id="upload-caption" type="text">
<label for="upload-width">Picture width</label><select id="upload-width"><option value="small">Small</option><option value="medium">Medium</option><option value="full">Full text width</option></select>
<p data-upload-status aria-live="polite"></p><p data-upload-error role="alert"></p>
<button type="button" data-upload-confirm>Add picture</button><button type="button" data-upload-cancel>Cancel</button></form></dialog>`;

/** Storage layers may wrap the browser's quota error; look through causes. */
function isQuotaFailure(error: unknown): boolean {
  for (let cause = error, depth = 0; depth < 4; depth++) {
    if (typeof cause !== "object" || cause === null) return false;
    if ("name" in cause && cause.name === "QuotaExceededError") return true;
    cause =
      "inner" in cause ? cause.inner : "cause" in cause ? cause.cause : null;
  }
  return false;
}

/** Author-facing explanation that leaves the manuscript unchanged. */
export function uploadFailure(error: unknown): string {
  if (error instanceof PictureRejectedError) return error.message;
  if (isQuotaFailure(error))
    return "Not enough browser storage to keep this picture. Your manuscript is unchanged. Free storage or download a full backup, then try again.";
  return "The picture could not be stored. Your manuscript is unchanged; try again.";
}

/**
 * The dialog collects a file and its description. `submit` stores the file
 * and places the picture; failures keep the dialog and its entries open.
 */
export function mountPictureUpload(
  root: HTMLElement,
  submit: (choice: PictureChoice) => Promise<AssetMetadata | undefined>,
) {
  const part = <T extends HTMLElement>(selector: string): T => {
    const found = root.querySelector<T>(selector);
    if (!found) throw new Error(`Missing picture upload control: ${selector}`);
    return found;
  };
  const dialog = part<HTMLDialogElement>("[data-upload]");
  const file = part<HTMLInputElement>("#picture-file");
  const alt = part<HTMLInputElement>("#upload-alt");
  const decorative = part<HTMLInputElement>("#upload-decorative");
  const caption = part<HTMLInputElement>("#upload-caption");
  const width = part<HTMLSelectElement>("#upload-width");
  const status = part("[data-upload-status]");
  const error = part("[data-upload-error]");
  const confirm = part<HTMLButtonElement>("[data-upload-confirm]");
  let busy = false;
  const chosenWidth = (): PictureBlock["width"] =>
    width.value === "small" || width.value === "full" ? width.value : "medium";
  const setBusy = (value: boolean) => {
    busy = value;
    for (const control of [file, alt, decorative, caption, width, confirm])
      control.disabled = value;
  };
  confirm.addEventListener("click", () => {
    const chosen = file.files?.[0];
    error.textContent = "";
    if (!chosen) {
      error.textContent = "Choose a picture file first.";
      return file.focus();
    }
    if (!decorative.checked && !alt.value.trim()) {
      error.textContent =
        "Add alt text, or mark the picture decorative if it adds no information.";
      return alt.focus();
    }
    setBusy(true);
    status.textContent = "Adding picture…";
    void submit({
      file: chosen,
      alt: alt.value,
      decorative: decorative.checked,
      caption: caption.value,
      width: chosenWidth(),
    })
      .then(
        (added) => {
          if (added) dialog.close();
        },
        (cause: unknown) => {
          console.error(
            "Picture upload failed",
            cause instanceof Error ? cause.name : "Unknown error",
          );
          error.textContent = uploadFailure(cause);
        },
      )
      .finally(() => {
        setBusy(false);
        status.textContent = "";
      });
  });
  part("[data-upload-cancel]").addEventListener("click", () => {
    if (!busy) dialog.close();
  });
  dialog.addEventListener("cancel", (event) => {
    if (busy) event.preventDefault();
  });
  return {
    open(title: string, initial: Described, returnFocus: HTMLElement) {
      part("#upload-title").textContent = title;
      file.value = "";
      alt.value = initial.alt;
      decorative.checked = initial.decorative;
      caption.value = initial.caption;
      width.value = initial.width;
      error.textContent = status.textContent = "";
      dialog.addEventListener("close", () => returnFocus.focus(), {
        once: true,
      });
      dialog.showModal();
      file.focus();
    },
    /** Report a failure discovered after the file was stored. */
    fail(message: string) {
      error.textContent = message;
    },
    busy: () => busy,
    /** Entered descriptions, retained in recovery downloads while busy. */
    draft: (): Described => ({
      alt: alt.value,
      decorative: decorative.checked,
      caption: caption.value,
      width: chosenWidth(),
    }),
    close: () => dialog.close(),
  };
}
