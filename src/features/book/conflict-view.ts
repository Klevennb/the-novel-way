import { compareChapters, type ComparedRun } from "./chapter-comparison";
import { orderedChapters, type SavedWritingBook } from "./writing-book";
import { proseOf, type ManuscriptDocument } from "../manuscript/content";

export const conflictMarkup = `
<section id="conflict" hidden aria-labelledby="conflict-title">
  <h2 id="conflict-title" tabindex="-1">Your draft needs recovery</h2>
  <p>Underlined text is added in your draft. Crossed-out text appears only in the saved chapter. Changes in emphasis are marked too.</p>
  <p class="help" data-summary></p>
  <div class="conflict-columns">
    <div>
      <h3 id="draft-heading">Your unsaved draft</h3>
      <div id="draft-copy" class="chapter-copy" role="region" aria-labelledby="draft-heading" tabindex="0"></div>
    </div>
    <div>
      <h3 id="saved-heading">Committed chapter</h3>
      <div id="committed-copy" class="chapter-copy" role="region" aria-labelledby="saved-heading" tabindex="0"></div>
    </div>
  </div>
  <button type="button" id="copy-draft">Copy my draft</button>
  <span aria-live="polite" data-copy-message></span>
  <p class="help">Copy saves only this chapter’s plain text to the clipboard. Download your draft to keep formatting and notes before switching to the saved version.</p>
  <button type="button" id="use-saved">Download draft and use saved version</button>
  <p id="conflict-message" aria-live="polite"></p>
</section>`;

// CSS draws a paragraph sign at each changed break. The selectable text
// contains just the actual newline, including when clipboard access fails.
function runText(run: ComparedRun): Node {
  if (!run.changed || !run.text.includes("\n"))
    return document.createTextNode(run.text);
  const fragment = document.createDocumentFragment();
  run.text.split("\n").forEach((line, index) => {
    if (index) {
      const marker = document.createElement("span");
      marker.className = "changed-break";
      marker.textContent = "\n";
      fragment.append(marker);
    }
    fragment.append(line);
  });
  return fragment;
}

function renderSide(
  panel: HTMLElement,
  runs: ComparedRun[],
  mark: "ins" | "del",
  empty: string,
) {
  const fragment = document.createDocumentFragment();
  for (const run of runs) {
    let node = runText(run);
    for (const tag of run.marks) {
      const emphasis = document.createElement(tag === "bold" ? "strong" : "em");
      emphasis.append(node);
      node = emphasis;
    }
    if (run.changed) {
      const change = document.createElement(mark);
      change.append(node);
      node = change;
    }
    fragment.append(node);
  }
  panel.replaceChildren(runs.length ? fragment : empty);
}

export function mountConflictView(root: HTMLElement) {
  function part(selector: string) {
    const node = root.querySelector<HTMLElement>(selector);
    if (!node) throw new Error(`Missing conflict control: ${selector}`);
    return node;
  }
  const draft = part("#draft-copy");
  const saved = part("#committed-copy");
  const copy = part("#copy-draft");
  const message = part("[data-copy-message]");
  let text = "";
  let previous: { revision: number; chapterId?: string } | undefined;

  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(text);
      message.textContent = "Draft copied.";
    } catch {
      draft.focus();
      const selection = window.getSelection();
      selection?.selectAllChildren(draft);
      message.textContent =
        selection?.isCollapsed === false
          ? "Copy the selected draft using your browser’s Copy command."
          : "Select the draft text and use your browser’s Copy command.";
    }
  });

  return (
    conflict: SavedWritingBook | undefined,
    chapterId: string | undefined,
    local: ManuscriptDocument | undefined,
  ) => {
    root.hidden = !conflict;
    if (!conflict) {
      if (!previous) return;
      previous = undefined;
      text = "";
      message.textContent = "";
      draft.replaceChildren();
      saved.replaceChildren();
      return;
    }
    // Polling republishes frozen snapshots. Leave scroll and selection alone
    // while the read-only draft and the saved revision are unchanged.
    if (
      previous?.revision === conflict.revision &&
      previous.chapterId === chapterId
    )
      return;
    const committed = orderedChapters(conflict.book).find(
      (chapter) => chapter.id === chapterId,
    );
    const result = compareChapters(committed?.document, local);
    renderSide(draft, result.draft, "ins", "This draft has no text.");
    renderSide(
      saved,
      result.saved,
      "del",
      committed
        ? "The saved chapter has no text."
        : "This chapter is absent from the saved manuscript.",
    );
    part("[data-summary]").textContent = result.coarse
      ? "These chapters differ too much to mark individual edits. Both versions are marked in full."
      : committed &&
          !result.draft.some((run) => run.changed) &&
          !result.saved.some((run) => run.changed)
        ? "No differences in chapter text or emphasis."
        : "";
    text = local?.blocks.map(proseOf).join("\n") ?? "";
    copy.toggleAttribute("disabled", !text.trim());
    message.textContent = "";
    previous = { revision: conflict.revision, chapterId };
  };
}
