import type { PictureDisplay } from "../reader";
import type { VersionManifest } from "./sharing-contract";
import type { Answer } from "./sharing-ports";

/** The published copy's pictures, fetched from the service using the caller's access. */
export function servicePictures(
  manifest: VersionManifest,
  fetch: (sha256: string) => Promise<Answer<Uint8Array>>,
): PictureDisplay & { dispose(): void } {
  const byAsset = new Map(
    manifest.pictures.map((picture) => [picture.assetId, picture]),
  );
  const shown = new Map<
    string,
    Promise<{ url: string; width: number; height: number } | undefined>
  >();
  const urls: string[] = [];
  let disposed = false;
  const load = async (assetId: string) => {
    const picture = byAsset.get(assetId);
    if (!picture) return undefined;
    const bytes = await fetch(picture.sha256);
    if (disposed || !bytes.ok) return undefined;
    const url = URL.createObjectURL(
      new Blob([new Uint8Array(bytes.value)], { type: picture.mediaType }),
    );
    urls.push(url);
    return { url, width: picture.width, height: picture.height };
  };
  return {
    unavailableMessage:
      "This picture couldn’t be displayed. Check your connection and try opening the chapter again.",
    display(assetId) {
      let loading = shown.get(assetId);
      if (!loading) {
        loading = load(assetId);
        shown.set(assetId, loading);
      }
      return loading;
    },
    dispose() {
      disposed = true;
      for (const url of urls) URL.revokeObjectURL(url);
      urls.length = 0;
      shown.clear();
    },
  };
}
