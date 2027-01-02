import type { MediaBlock, PictureBlock } from "../manuscript/content";
import type { AssetMetadata, PictureLibrary } from "../media";
import {
  mountPictureUpload,
  pictureUploadMarkup,
  type PictureChoice,
} from "./picture-upload-dialog";
import { label, omittedKind, placed } from "./picture-panel-text";

/** The editor operations the panel needs; all are undoable edits. */
export interface PictureEditor {
  mediaBlocks(): MediaBlock[];
  selectedMedia(): MediaBlock | undefined;
  insertMedia(block: MediaBlock): void;
  replaceMedia(block: MediaBlock): void;
  moveMedia(id: string, direction: -1 | 1): boolean;
  removeMedia(id: string): void;
  selectMedia(id: string): void;
}
export interface PicturePanelPorts {
  editor(): PictureEditor | undefined;
  /** Book/chapter identity, rechecked after a picture is stored. */
  identity(): string;
  editable(): boolean;
  newId(): string;
  library: PictureLibrary;
}
/** Text typed into a details field but not yet applied to the chapter. */
interface PendingDetails {
  blockId: string;
  alt?: string;
  caption?: string;
  description?: string;
}

const markup = `<div data-pictures-intro><h3>Pictures</h3><p class="help">Pictures sit between paragraphs. Placeholders reserve a place and appear only while writing. Select a picture and press Alt+Up or Alt+Down to move it.</p></div>
<button type="button" data-insert-picture>Insert picture…</button><button type="button" data-insert-placeholder>Insert picture placeholder</button>
<div data-pictures-list><label for="chapter-pictures">Pictures in this chapter</label><select id="chapter-pictures"></select></div>
<div data-picture-details><p data-picture-kind></p>
<div data-for="picture"><label for="picture-alt">Alt text</label><input id="picture-alt" type="text"><label><input id="picture-decorative" type="checkbox"> Decorative picture: no alt text is needed</label><label for="picture-caption">Caption (optional)</label><input id="picture-caption" type="text"><label for="picture-width">Picture width</label><select id="picture-width"><option value="small">Small</option><option value="medium">Medium</option><option value="full">Full text width</option></select></div>
<div data-for="picture-placeholder"><label for="placeholder-description">Placeholder description</label><input id="placeholder-description" type="text"></div>
<button type="button" data-move="-1">Move up</button><button type="button" data-move="1">Move down</button><button type="button" data-replace>Replace picture file…</button><button type="button" data-remove-picture>Remove from chapter</button></div>
<p data-picture-message aria-live="polite"></p><p data-picture-error role="alert"></p>${pictureUploadMarkup}`;

export function mountPicturePanel(root: HTMLElement, ports: PicturePanelPorts) {
  root.innerHTML = markup;
  const part = <T extends HTMLElement>(selector: string): T => {
    const found = root.querySelector<T>(selector);
    if (!found) throw new Error(`Missing picture control: ${selector}`);
    return found;
  };
  const list = part<HTMLSelectElement>("#chapter-pictures");
  const alt = part<HTMLInputElement>("#picture-alt");
  const decorative = part<HTMLInputElement>("#picture-decorative");
  const caption = part<HTMLInputElement>("#picture-caption");
  const width = part<HTMLSelectElement>("#picture-width");
  const description = part<HTMLInputElement>("#placeholder-description");
  const replace = part<HTMLButtonElement>("[data-replace]");
  const message = part("[data-picture-message]");
  const error = part("[data-picture-error]");
  const insertPicture = part<HTMLButtonElement>("[data-insert-picture]");
  let current: string | undefined;
  let pending: PendingDetails | undefined;
  /** Upload target captured when the dialog opened. */
  let target: {
    mode: "insert" | "replace";
    blockId?: string;
    identity: string;
  } = { mode: "insert", identity: ports.identity() };

  const blocks = () => ports.editor()?.mediaBlocks() ?? [];
  const shown = () => blocks().find((block) => block.id === current);
  const report = (text: string, failure = false) => {
    message.textContent = failure ? "" : text;
    error.textContent = failure ? text : "";
  };
  const attempt = (action: () => void) => {
    try {
      action();
    } catch (cause) {
      console.error(
        "Picture command failed",
        cause instanceof Error ? cause.name : "Unknown error",
      );
      report(
        "The picture could not be changed. Your chapter is unchanged; check editing control and try again.",
        true,
      );
    }
    render();
  };

  function render() {
    const all = blocks();
    const selected = ports.editor()?.selectedMedia();
    if (selected && (!pending || pending.blockId === selected.id))
      current = selected.id;
    if (!all.some((block) => block.id === current)) {
      current = all[0]?.id;
      pending = undefined;
    }
    list.replaceChildren(
      ...all.map((block, index) => new Option(label(block, index), block.id)),
    );
    list.value = current ?? "";
    // With nothing to manage, only the ways to add a picture show.
    part("[data-pictures-intro]").hidden = !all.length;
    part("[data-pictures-list]").hidden = !all.length;
    const block = shown();
    part("[data-picture-details]").hidden = !block;
    const editable = ports.editable() && !upload.busy();
    for (const control of root.querySelectorAll<
      HTMLInputElement | HTMLSelectElement | HTMLButtonElement
    >(
      "[data-picture-details] :is(input, select, button), [data-insert-picture], [data-insert-placeholder]",
    ))
      control.disabled = !editable;
    if (!block) return;
    part("[data-picture-kind]").textContent =
      block.kind !== "picture"
        ? "Selected placeholder (shown only while writing)"
        : "omitted" in block
          ? omittedKind(block)
          : "Selected picture";
    part('[data-for="picture"]').hidden = block.kind !== "picture";
    part('[data-for="picture-placeholder"]').hidden = block.kind === "picture";
    replace.textContent =
      block.kind !== "picture"
        ? "Add picture file…"
        : "omitted" in block
          ? "Reattach picture file…"
          : "Replace picture file…";
    const draft = pending?.blockId === block.id ? pending : undefined;
    if (block.kind === "picture") {
      alt.value = draft?.alt ?? block.alt;
      caption.value = draft?.caption ?? block.caption;
      decorative.checked = block.decorative;
      width.value = block.width;
    } else description.value = draft?.description ?? block.description;
  }

  /** Apply pending fields plus the current checkbox and width choices. */
  const commit = () =>
    attempt(() => {
      const block = shown();
      const editor = ports.editor();
      if (!block || !editor) return;
      const draft = pending?.blockId === block.id ? pending : undefined;
      pending = undefined;
      if (block.kind === "picture-placeholder") {
        const next = draft?.description ?? block.description;
        if (next !== block.description)
          editor.replaceMedia({ ...block, description: next });
        return;
      }
      const next: PictureBlock = {
        ...block,
        alt: draft?.alt ?? block.alt,
        caption: draft?.caption ?? block.caption,
        decorative: decorative.checked,
        width:
          width.value === "small" || width.value === "full"
            ? width.value
            : "medium",
      };
      if (!next.decorative && !next.alt.trim())
        return report(
          "Alt text is required unless the picture is decorative. The previous description was kept.",
          true,
        );
      if (JSON.stringify(next) !== JSON.stringify(block)) {
        editor.replaceMedia(next);
        report("Picture details saved to the chapter.");
      }
    });
  for (const [field, key] of [
    [alt, "alt"],
    [caption, "caption"],
    [description, "description"],
  ] as const) {
    field.addEventListener("input", () => {
      if (!current) return;
      pending = {
        ...(pending?.blockId === current ? pending : { blockId: current }),
        [key]: field.value,
      };
    });
    field.addEventListener("change", commit);
  }
  decorative.addEventListener("change", commit);
  width.addEventListener("change", commit);

  list.addEventListener("change", () =>
    attempt(() => {
      current = list.value;
      ports.editor()?.selectMedia(list.value);
    }),
  );
  for (const button of root.querySelectorAll<HTMLButtonElement>("[data-move]"))
    button.addEventListener("click", () =>
      attempt(() => {
        const direction = button.dataset.move === "-1" ? -1 : 1;
        if (current && ports.editor()?.moveMedia(current, direction))
          report(direction < 0 ? "Moved up." : "Moved down.");
        else report("It is already at the edge of the chapter.");
      }),
    );
  part("[data-remove-picture]").addEventListener("click", () =>
    attempt(() => {
      if (!current) return;
      ports.editor()?.removeMedia(current);
      pending = undefined;
      report(
        "Removed from the chapter. Attached notes are kept as detached; use Undo to restore it.",
      );
      insertPicture.focus();
    }),
  );
  part("[data-insert-placeholder]").addEventListener("click", () =>
    attempt(() => {
      const id = ports.newId();
      ports
        .editor()
        ?.insertMedia({ id, kind: "picture-placeholder", description: "" });
      current = id;
      report("Placeholder inserted.");
      render();
      description.focus();
    }),
  );

  const upload = mountPictureUpload(root, store);
  async function store(
    choice: PictureChoice,
  ): Promise<AssetMetadata | undefined> {
    const asset = await ports.library.add(choice.file, choice.file.name);
    const editor = ports.editor();
    // Storing is asynchronous: never place a picture into a chapter, book or
    // tab state other than the one the author chose it for.
    if (!editor || !ports.editable() || ports.identity() !== target.identity) {
      upload.fail(
        "Editing changed while the picture was stored, so it was not placed. Your manuscript is unchanged; try again.",
      );
      return undefined;
    }
    const id = target.blockId ?? ports.newId();
    const previous = blocks().find((item) => item.id === id);
    const block: PictureBlock = {
      id,
      kind: "picture",
      assetId: asset.id,
      alt: choice.alt,
      decorative: choice.decorative,
      caption: choice.caption,
      width: choice.width,
    };
    if (target.mode === "insert") editor.insertMedia(block);
    else editor.replaceMedia(block);
    current = id;
    report(placed(target.mode, previous, asset));
    render();
    return asset;
  }
  insertPicture.addEventListener("click", () => {
    target = { mode: "insert", identity: ports.identity() };
    upload.open(
      "Add picture",
      { alt: "", decorative: false, caption: "", width: "medium" },
      part("[data-pictures-list]").hidden ? insertPicture : list,
    );
  });
  replace.addEventListener("click", () => {
    const block = shown();
    if (!block) return;
    target = { mode: "replace", blockId: block.id, identity: ports.identity() };
    upload.open(
      block.kind !== "picture"
        ? "Add picture file"
        : "omitted" in block
          ? "Reattach picture file"
          : "Replace picture file",
      block.kind === "picture"
        ? block
        : { alt: "", decorative: false, caption: "", width: "medium" },
      replace,
    );
  });
  render();
  return {
    render,
    hasUnsafeWork: () => !!pending || upload.busy(),
    recoveryDraft: () => ({
      pendingDetails: structuredClone(pending),
      upload: upload.busy() ? upload.draft() : undefined,
    }),
    dispose: () => upload.close(),
  };
}
