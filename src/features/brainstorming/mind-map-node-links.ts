import { requiredElement } from "./board-controller";
import { chapterLabel } from "./board-labels";
import type { MindMap, MindMapNode } from "./mind-map";
import type { MapController, MindMapsSnapshot } from "./mind-map-controller";

/**
 * Chapter links of the selected node. Links follow chapter identity; a link
 * to a chapter in trash is shown as unavailable, never relinked.
 */
export function mountNodeLinks(root: HTMLElement, controller: MapController) {
  root.innerHTML = `<h4>Linked chapters</h4><ul data-node-links></ul>
    <label for="node-chapter">Chapter to link to node</label><select id="node-chapter"></select><button type="button" data-link>Link chapter to node</button>`;
  const list = requiredElement<HTMLUListElement>(root, "[data-node-links]");
  const chapter = requiredElement<HTMLSelectElement>(root, "#node-chapter");
  const link = requiredElement<HTMLButtonElement>(root, "[data-link]");
  let target: { map: MindMap; node: MindMapNode } | undefined;
  let key = "";

  link.addEventListener("click", () => {
    if (!target || !chapter.value) return;
    const name = chapter.selectedOptions[0]?.textContent ?? "chapter";
    controller.execute(
      {
        kind: "link-chapter",
        mapId: target.map.id,
        nodeId: target.node.id,
        chapterId: chapter.value,
      },
      `Linked ${name} to ${target.node.title}.`,
    );
  });
  function renderList(snapshot: MindMapsSnapshot, linked: string[]): void {
    list.replaceChildren();
    if (!linked.length) list.textContent = "No linked chapters.";
    for (const chapterId of linked) {
      const label = chapterLabel(
        chapterId,
        snapshot.chapters,
        snapshot.removedChapters,
      );
      const row = document.createElement("li");
      const unlink = document.createElement("button");
      unlink.type = "button";
      unlink.textContent = `Unlink ${label.text}`;
      unlink.disabled = !snapshot.editable;
      unlink.addEventListener("click", () => {
        if (target)
          controller.execute(
            {
              kind: "unlink-chapter",
              mapId: target.map.id,
              nodeId: target.node.id,
              chapterId,
            },
            `Unlinked ${label.text}.`,
          );
      });
      row.append(label.text, " ", unlink);
      list.append(row);
    }
  }
  return {
    render(
      snapshot: MindMapsSnapshot,
      map?: MindMap,
      node?: MindMapNode,
    ): void {
      target = map && node ? { map, node } : undefined;
      const linked = node?.chapterIds ?? [];
      const next = JSON.stringify([
        linked,
        snapshot.chapters,
        snapshot.removedChapters,
        snapshot.editable,
      ]);
      if (next !== key) {
        key = next;
        renderList(snapshot, linked);
      }
      const available = snapshot.chapters.filter(
        (item) => !linked.includes(item.id),
      );
      const chosen = chapter.value;
      chapter.replaceChildren(
        ...available.map((item) => new Option(item.title, item.id)),
      );
      if (available.some((item) => item.id === chosen)) chapter.value = chosen;
      if (!available.length)
        chapter.replaceChildren(
          new Option(
            snapshot.chapters.length
              ? "All chapters are linked"
              : "No chapters in the manuscript",
            "",
          ),
        );
      chapter.disabled = !snapshot.editable || !target;
      link.disabled = !snapshot.editable || !target || !chapter.value;
    },
  };
}
