import type { MediaBlock, OmittedPicture } from "../manuscript";
import type { AssetMetadata } from "../media";

/** Wording for the Pictures panel, kept apart from its DOM wiring. */
export const label = (block: MediaBlock, index: number) =>
  block.kind === "picture"
    ? `Picture ${index + 1}: ${block.caption || (block.decorative ? "decorative" : block.alt)}${"omitted" in block ? " (file not included)" : ""}`
    : `Placeholder ${index + 1}: ${block.description || "no description"}`;

/** Identify the omitted file so the author can find it again. */
export const omittedKind = ({ omitted }: OmittedPicture) =>
  `Selected picture: its file (${omitted.name || "unnamed file"}, ${omitted.width}×${omitted.height}) was not included in the book transfer. Reattach the file to show it again; the picture keeps its notes.`;

/** Reattachment never matches files implicitly; it only reports the comparison. */
export const placed = (
  mode: "insert" | "replace",
  previous: MediaBlock | undefined,
  asset: AssetMetadata,
) => {
  if (mode === "insert") return "Picture added.";
  if (!previous || !("omitted" in previous)) return "Picture file updated.";
  return previous.omitted.sha256 === asset.sha256
    ? "Picture file reattached. It is the same file the transfer left out."
    : "Picture file reattached. It differs from the file the transfer left out.";
};
