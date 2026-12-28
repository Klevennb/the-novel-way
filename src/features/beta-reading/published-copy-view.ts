import type { PictureDisplay } from "../reader";
import { previewBody } from "./round-markup";
import { mountRoundPreview } from "./round-preview-view";
import type { SharedRound, VersionManifest } from "./sharing-contract";
import type { Answer } from "./sharing-ports";
import { problemMessages } from "./sharing-markup";
import type { PublishedCopy } from "./sharing-rounds";

export interface PublishedCopyPorts {
  copy(roundId: string): Promise<Answer<PublishedCopy>>;
  picture(roundId: string, sha256: string): Promise<Answer<Uint8Array>>;
  /** The viewer closed; return focus to where it was opened. */
  closed(round: SharedRound): void;
}
export interface PublishedCopyView {
  show(round: SharedRound): Promise<void>;
  hide(): void;
}

const dates = new Intl.DateTimeFormat("en", { dateStyle: "medium" });
const plural = (count: number, one: string) =>
  `${count} ${count === 1 ? one : `${one}s`}`;

/** The published copy's pictures, fetched from the service as the author's. */
function servicePictures(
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
  const load = async (assetId: string) => {
    const picture = byAsset.get(assetId);
    if (!picture) return undefined;
    const bytes = await fetch(picture.sha256);
    if (!bytes.ok) return undefined;
    const url = URL.createObjectURL(
      new Blob([new Uint8Array(bytes.value)], { type: picture.mediaType }),
    );
    urls.push(url);
    return { url, width: picture.width, height: picture.height };
  };
  return {
    display(assetId) {
      let loading = shown.get(assetId);
      if (!loading) {
        loading = load(assetId);
        shown.set(assetId, loading);
      }
      return loading;
    },
    dispose() {
      for (const url of urls) URL.revokeObjectURL(url);
      urls.length = 0;
      shown.clear();
    },
  };
}

/**
 * A round's copy exactly as the sharing service holds it. It is read from
 * the service, never from the local book, so later edits never appear here.
 */
export function mountPublishedCopy(
  section: HTMLElement,
  localPreview: HTMLElement,
  ports: PublishedCopyPorts,
): PublishedCopyView {
  const find = <T extends HTMLElement>(selector: string): T => {
    const found = section.querySelector<T>(selector);
    if (!found)
      throw new Error(`Published copy control is missing: ${selector}`);
    return found;
  };
  const heading = find<HTMLElement>("#published-title");
  const about = find<HTMLElement>("#published-about");
  const status = find<HTMLElement>("#published-status");
  const body = find<HTMLElement>("#published-body");
  let current: SharedRound | undefined;
  let pictures: ReturnType<typeof servicePictures> | undefined;
  let request = 0;

  function hide() {
    pictures?.dispose();
    pictures = undefined;
    section.hidden = true;
    localPreview.hidden = false;
    body.replaceChildren();
    request++;
  }

  find<HTMLButtonElement>("#published-back").addEventListener("click", () => {
    const round = current;
    hide();
    if (round) ports.closed(round);
  });

  return {
    async show(round) {
      hide();
      const at = request;
      current = round;
      section.hidden = false;
      localPreview.hidden = true;
      heading.textContent = `Published copy: ${round.name}`;
      about.textContent = `Version 1, published ${round.publishedAt ? dates.format(new Date(round.publishedAt)) : ""}. This is the copy on the sharing service. Changes you make to your book afterwards don't change it.`;
      status.textContent = "Loading the published copy…";
      status.classList.remove("is-problem");
      heading.focus();
      const copy = await ports.copy(round.id).catch((error: unknown) => {
        console.error(
          "The published copy could not be read",
          error instanceof Error ? error.name : "Unknown error",
        );
        return { ok: false, error: "unavailable" } as const;
      });
      if (at !== request) return;
      if (!copy.ok) {
        status.textContent = problemMessages[copy.error];
        status.classList.add("is-problem");
        return;
      }
      status.textContent = "";
      body.innerHTML = previewBody(
        "published",
        "Chapters in the published copy",
      );
      pictures = servicePictures(copy.value.record.manifest, (sha256) =>
        ports.picture(round.id, sha256),
      );
      mountRoundPreview(body, pictures, {
        prefix: "published",
        summary: (counts) =>
          `This copy has ${[
            plural(counts.chapters, "chapter"),
            plural(counts.words, "word"),
            counts.pictures ? plural(counts.pictures, "picture") : "",
          ]
            .filter(Boolean)
            .join(", ")}.`,
        unavailable: (count) =>
          count
            ? `${plural(count, "picture")} couldn't be loaded from the sharing service. Try viewing the copy again.`
            : "",
      }).show(copy.value.round);
    },
    hide,
  };
}
