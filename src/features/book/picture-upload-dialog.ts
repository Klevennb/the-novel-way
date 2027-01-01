import { isQuotaFailure } from "../../shared/primitives/storage-errors";
import { guardDialogEntries } from "../../shared/ui/dialog-guard";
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
<button type="button" data-upload-confirm data-main>Add picture</button><button type="button" data-upload-cancel>Cancel</button></form></dialog>`;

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
  /** The entries the dialog opened with; unset once it closes on purpose. */
  let initial: Described | undefined;
  let returnFocus: HTMLElement | undefined;
  const chosenWidth = (): PictureBlock["width"] =>
    width.value === "small" || width.value === "full" ? width.value : "medium";
  const setBusy = (value: boolean) => {
    busy = value;
    for (const control of [file, alt, decorative, caption, width, confirm])
      control.disabled = value;
  };
  const draft = (): Described => ({
    alt: alt.value,
    decorative: decorative.checked,
    caption: caption.value,
    width: chosenWidth(),
  });
  // Typed descriptions and a chosen file survive Escape and stray closes.
  const dirty = () =>
    busy ||
    (!!initial &&
      (!!file.files?.length ||
        JSON.stringify(draft()) !== JSON.stringify(initial)));
  const close = () => {
    initial = undefined;
    if (dialog.open) dialog.close();
  };
  guardDialogEntries(dialog, {
    dirty,
    refused: () => {
      error.textContent = busy
        ? "The picture is still being added. Wait for it to finish."
        : "Add the picture, or choose Cancel to discard what you entered.";
    },
  });
  dialog.addEventListener("close", () => {
    if (!dialog.open) returnFocus?.focus();
  });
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
          if (added) close();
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
    if (!busy) close();
  });
  return {
    open(title: string, entries: Described, trigger: HTMLElement) {
      part("#upload-title").textContent = title;
      file.value = "";
      alt.value = entries.alt;
      decorative.checked = entries.decorative;
      caption.value = entries.caption;
      width.value = entries.width;
      error.textContent = status.textContent = "";
      initial = draft();
      returnFocus = trigger;
      dialog.showModal();
      file.focus();
    },
    /** Report a failure discovered after the file was stored. */
    fail(message: string) {
      error.textContent = message;
    },
    busy: () => busy,
    /** Entered descriptions, retained in recovery downloads while busy. */
    draft,
    close,
  };
}
