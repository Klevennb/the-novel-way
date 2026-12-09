import type { Node } from "prosemirror-model";
import type { NodeView } from "prosemirror-view";

/** Resolves a stored picture to a local display URL and its pixel size. */
export type PictureSource = (
  assetId: string,
) => Promise<{ url: string; width: number; height: number } | undefined>;

const UNAVAILABLE =
  "Picture file unavailable. Replace the picture or restore a full backup that contains it.";

/**
 * Draw a picture block from local bytes only. The image keeps its aspect
 * ratio at the chosen width; a missing file is shown rather than hidden.
 */
export function pictureNodeView(source: PictureSource) {
  return (initial: Node): NodeView => {
    let node = initial;
    let requested: string | undefined;
    const dom = document.createElement("figure");
    const image = document.createElement("img");
    const missing = document.createElement("p");
    const caption = document.createElement("figcaption");
    missing.className = "picture-missing";
    missing.textContent = UNAVAILABLE;
    dom.append(image, missing, caption);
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
    const render = () => {
      const attrs = node.attrs;
      dom.dataset.blockId = String(attrs.id);
      dom.className = `picture picture--${String(attrs.width)}`;
      image.alt = attrs.decorative ? "" : String(attrs.alt);
      caption.textContent = String(attrs.caption);
      caption.hidden = !attrs.caption;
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
