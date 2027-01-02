import { requiredElement } from "./board-controller";
import type { MapController, MindMapsSnapshot } from "./mind-map-controller";

function restoreRow(
  text: string,
  attribute: string,
  id: string,
  editable: boolean,
  restore: () => void,
): HTMLLIElement {
  const row = document.createElement("li");
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = text;
  button.setAttribute(attribute, id);
  button.disabled = !editable;
  button.addEventListener("click", restore);
  row.append(button);
  return row;
}

const plural = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? "" : "s"}`;

/**
 * Removed branches of the open map and removed maps, kept with their
 * descendants, order, chapter links and layout until restored.
 */
export function mountMapTrash(root: HTMLElement, controller: MapController) {
  root.innerHTML = `<h3>Map trash</h3><p>Removed branches and maps keep their nodes, order, chapter links and layout.</p>
    <h4>Removed branches of this map</h4><ul data-branch-trash></ul><h4>Removed maps</h4><ul data-map-trash></ul>`;
  const branches = requiredElement<HTMLUListElement>(
    root,
    "[data-branch-trash]",
  );
  const maps = requiredElement<HTMLUListElement>(root, "[data-map-trash]");
  let key = "";
  return {
    render(snapshot: MindMapsSnapshot): void {
      const map = controller.map();
      const { mindMaps, editable } = snapshot;
      // Map trash appears only while it holds a removed branch or map.
      root.hidden = !map?.nodeTrash.length && !mindMaps.mapTrash.length;
      const next = JSON.stringify([
        map?.id,
        map?.nodeTrash,
        map?.nodes.map((node) => node.title),
        mindMaps.mapTrash.map((item) => [item.map.id, item.map.name]),
        editable,
      ]);
      if (next === key) return;
      key = next;
      const focused = root.ownerDocument.activeElement;
      const refocus =
        focused instanceof HTMLElement && root.contains(focused)
          ? [...focused.attributes].find((item) =>
              item.name.startsWith("data-restore"),
            )
          : undefined;
      const known = [
        ...(map?.nodes ?? []),
        ...(map?.nodeTrash.flatMap((item) => item.nodes) ?? []),
      ];
      branches.replaceChildren(
        ...(map?.nodeTrash ?? []).flatMap(({ nodes }) => {
          const [top] = nodes;
          if (!top || !map) return [];
          const parent =
            known.find((node) => node.id === top.parentId)?.title ??
            "its parent";
          return [
            restoreRow(
              `Restore branch ${top.title} (${plural(nodes.length, "node")}) under ${parent}`,
              "data-restore-node",
              top.id,
              editable,
              () => {
                if (
                  controller.execute(
                    { kind: "restore-node", mapId: map.id, id: top.id },
                    `Restored ${top.title} under ${parent}.`,
                  )
                )
                  controller.selectNode(top.id, true);
              },
            ),
          ];
        }),
      );
      if (!branches.children.length)
        branches.textContent = "No removed branches.";
      maps.replaceChildren(
        ...mindMaps.mapTrash.map(({ map: removed }) =>
          restoreRow(
            `Restore map ${removed.name}`,
            "data-restore-map",
            removed.id,
            editable,
            () => {
              if (
                controller.execute(
                  { kind: "restore-map", mapId: removed.id },
                  `Restored map ${removed.name}.`,
                )
              )
                controller.openMap(removed.id);
            },
          ),
        ),
      );
      if (!maps.children.length) maps.textContent = "No removed maps.";
      if (refocus) {
        const target = root.querySelector<HTMLElement>(
          `[${refocus.name}="${CSS.escape(refocus.value)}"]`,
        );
        (
          target ??
          root.querySelector<HTMLElement>(
            "[data-restore-node], [data-restore-map]",
          )
        )?.focus();
      }
    },
  };
}
