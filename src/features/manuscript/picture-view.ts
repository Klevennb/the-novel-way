import type { Node } from "prosemirror-model";
import type { NodeView } from "prosemirror-view";
import { omittedPictureSourceSchema } from "./validation";

/** Resolves a stored picture to a local display URL and its pixel size. */
export type PictureSource = (
  assetId: string,
) => Promise<{ url: string; width: number; height: number } | undefined>;

const UNAVAILABLE =
  "Picture file unavailable. Replace the picture or restore a full backup that contains it.";

/** Explains a deliberately omitted file; distinct from a damaged one. */
function omittedText(raw: unknown): string {
  const source = omittedPictureSourceSchema.safeParse(raw);
  const named = source.success
    ? ` (${source.data.name || "unnamed file"}, ${source.data.width}×${source.data.height})`
    : "";
  return `Picture file not included in the book transfer${named}. Select this picture and choose “Reattach picture file…” in the Pictures panel.`;
}

/**
 * Draw a picture block from local bytes only. The image keeps its aspect
 * ratio at the chosen width; a missing file is shown rather than hidden, and
 * a file omitted by a book transfer is labeled as such.
 */
export function pictureNodeView(source: PictureSource) {
  return (initial: Node): NodeView => {
    let node = initial;
    let requested: string | undefined;
    const dom = document.createElement("figure");
    const image = document.createElement("img");
    const missing = document.createElement("p");
    const omitted = document.createElement("p");
    const caption = document.createElement("figcaption");
    missing.className = "picture-missing";
    missing.textContent = UNAVAILABLE;
    omitted.className = "picture-omitted";
    dom.append(image, missing, omitted, caption);
    const showMissing = (assetId: string) => {
      if (requested !== assetId) return;
      image.hidden = true;
      missing.hidden = false;
    };
    const load = (assetId: string) => {
      requested = assetId;
      image.hidden = missing.hidden = true;
      image.removeAttribute("src");
      source(assetId).then(
        (shown) => {
          if (!shown) return showMissing(assetId);
          if (requested !== assetId) return;
          image.width = shown.width;
          image.height = shown.height;
          image.src = shown.url;
          image.hidden = false;
        },
        () => showMissing(assetId),
      );
    };
    const showOmitted = (raw: unknown) => {
      requested = undefined;
      image.hidden = missing.hidden = true;
      image.removeAttribute("src");
      omitted.hidden = false;
      omitted.textContent = omittedText(raw);
    };
    const render = () => {
      const attrs = node.attrs;
      dom.dataset.blockId = String(attrs.id);
      dom.className = `picture picture--${String(attrs.width)}`;
      image.alt = attrs.decorative ? "" : String(attrs.alt);
      caption.textContent = String(attrs.caption);
      caption.hidden = !attrs.caption;
      if (attrs.omitted !== null) return showOmitted(attrs.omitted);
      omitted.hidden = true;
      if (attrs.assetId !== requested) load(String(attrs.assetId));
    };
    render();
    return {
      dom,
      update(next) {
        if (next.type !== node.type) return false;
        node = next;
        render();
        return true;
      },
      ignoreMutation: () => true,
      destroy() {
        requested = undefined;
      },
    };
  };
}
