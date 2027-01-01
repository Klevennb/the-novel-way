import { requiredElement, setEditable } from "./board-controller";
import {
  branchIds,
  childNodes,
  type MindMap,
  type MindMapNode,
} from "./mind-map";
import { structuralMove, type StructuralMove } from "./mind-map-moves";
import type {
  MapController,
  MapPart,
  MindMapsSnapshot,
} from "./mind-map-controller";
import { mountNodeLinks } from "./mind-map-node-links";

const MOVES: [StructuralMove, string][] = [
  ["up", "Move branch up"],
  ["down", "Move branch down"],
  ["indent", "Move under previous branch"],
  ["outdent", "Move out one level"],
];

/**
 * The selected node: its text, new branches, keyboard moves, reparenting,
 * collapse, chapter links and removal. Unsaved text stays bound to the book,
 * map and node it was typed for; refreshes never overwrite it.
 */
export function mountNodePanel(
  root: HTMLElement,
  controller: MapController,
): MapPart & { focusTitle(): void } {
  root.innerHTML = `<h3 id="selected-node-heading" tabindex="-1">Selected node</h3>
    <p data-none>Select a node on the map or in the outline.</p>
    <p data-orphan role="alert"></p>
    <div data-editor>
    <form data-edit-node><label for="node-title">Node title</label><input id="node-title" required>
    <label for="node-body">Node notes</label><textarea id="node-body" rows="3"></textarea>
    <button data-main>Save node</button><button type="button" data-discard>Discard node changes</button></form>
    <form data-add-node><label for="branch-title">New branch title</label><input id="branch-title" required>
    <button data-main>Add child branch</button><button type="button" data-add-sibling>Add sibling branch</button></form>
    <div role="group" aria-label="Move selected branch">${MOVES.map(
      ([move, label]) =>
        `<button type="button" data-move="${move}">${label}</button>`,
    ).join("")}</div>
    <label for="node-parent">Move branch under</label><select id="node-parent"></select><button type="button" data-reparent>Move to chosen node</button>
    <p><button type="button" data-collapse></button></p>
    <div data-links></div>
    <p><button type="button" data-copy>Copy to idea board</button></p>
    <p><button type="button" data-remove>Remove branch</button></p></div>`;
  const title = requiredElement<HTMLInputElement>(root, "#node-title");
  const body = requiredElement<HTMLTextAreaElement>(root, "#node-body");
  const branch = requiredElement<HTMLInputElement>(root, "#branch-title");
  const parent = requiredElement<HTMLSelectElement>(root, "#node-parent");
  const collapse = requiredElement<HTMLButtonElement>(root, "[data-collapse]");
  const links = mountNodeLinks(
    requiredElement(root, "[data-links]"),
    controller,
  );
  type Draft = { bookId: string; mapId: string; nodeId: string };
  let editing: Draft | undefined;
  let adding: Draft | undefined;
  const current = (): { map: MindMap; node: MindMapNode } | undefined => {
    const map = controller.map();
    const node = map?.nodes.find(
      (item) => item.id === controller.selectedNodeId(),
    );
    return map && node ? { map, node } : undefined;
  };
  const bind = (): Draft | undefined => {
    const found = current();
    return (
      found && {
        bookId: controller.snapshot().bookId,
        mapId: found.map.id,
        nodeId: found.node.id,
      }
    );
  };
  const sameBook = (draft: Draft) => {
    if (draft.bookId === controller.snapshot().bookId) return true;
    controller.announce(
      "These changes belong to another book. Download a recovery copy before continuing.",
    );
    return false;
  };

  requiredElement(root, "[data-edit-node]").addEventListener("input", () => {
    editing ??= bind();
    controller.draftChanged();
  });
  requiredElement(root, "[data-edit-node]").addEventListener(
    "submit",
    (event) => {
      event.preventDefault();
      if (!editing || !sameBook(editing)) return;
      const { mapId, nodeId } = editing;
      const done = controller.execute(
        {
          kind: "edit-node",
          mapId,
          id: nodeId,
          title: title.value,
          body: body.value,
        },
        `Saved node ${title.value.trim()}.`,
      );
      if (!done) return;
      editing = undefined;
      controller.draftChanged();
    },
  );
  requiredElement(root, "[data-discard]").addEventListener("click", () => {
    editing = undefined;
    controller.draftChanged();
    render(controller.snapshot());
    title.focus();
  });
  branch.addEventListener("input", () => {
    adding = branch.value ? (adding ?? bind()) : undefined;
    controller.draftChanged();
  });
  const addBranch = (sibling: boolean) => {
    const found = current();
    if (!adding || !found || !sameBook(adding)) return;
    if (sibling && !found.node.parentId) {
      controller.announce(
        "The central topic has no siblings. Add a child branch instead.",
      );
      return;
    }
    const parentId = sibling ? (found.node.parentId ?? "") : found.node.id;
    const index = sibling
      ? childNodes(found.map.nodes, parentId).findIndex(
          (item) => item.id === found.node.id,
        ) + 1
      : undefined;
    const result = controller.execute(
      {
        kind: "add-node",
        mapId: found.map.id,
        parentId,
        title: branch.value,
        index,
      },
      `Added ${branch.value.trim()} under ${found.map.nodes.find((item) => item.id === parentId)?.title ?? "the map"}.`,
    );
    if (!result?.createdId) return;
    branch.value = "";
    adding = undefined;
    controller.draftChanged();
    controller.selectNode(result.createdId);
    branch.focus();
  };
  requiredElement(root, "[data-add-node]").addEventListener(
    "submit",
    (event) => {
      event.preventDefault();
      addBranch(false);
    },
  );
  requiredElement(root, "[data-add-sibling]").addEventListener("click", () =>
    addBranch(true),
  );
  for (const [move] of MOVES)
    requiredElement(root, `[data-move="${move}"]`).addEventListener(
      "click",
      () => {
        const found = current();
        if (!found) return;
        const result = structuralMove(found.map, found.node.id, move);
        if (result.kind === "move")
          controller.execute(result.command, result.announcement);
        else controller.announce(result.message);
      },
    );
  requiredElement(root, "[data-reparent]").addEventListener("click", () => {
    const found = current();
    const target = found?.map.nodes.find((item) => item.id === parent.value);
    if (!found || !target) return;
    controller.execute(
      {
        kind: "move-node",
        mapId: found.map.id,
        id: found.node.id,
        parentId: target.id,
        index: childNodes(found.map.nodes, target.id).filter(
          (item) => item.id !== found.node.id,
        ).length,
      },
      `Moved ${found.node.title} under ${target.title}.`,
    );
  });
  collapse.addEventListener("click", () => {
    const found = current();
    if (!found) return;
    const collapsed = !found.node.collapsed;
    controller.execute(
      {
        kind: "set-collapsed",
        mapId: found.map.id,
        id: found.node.id,
        collapsed,
      },
      `${collapsed ? "Collapsed" : "Expanded"} ${found.node.title}.`,
    );
  });
  requiredElement(root, "[data-copy]").addEventListener("click", () => {
    const found = current();
    if (!found || editing || controller.snapshot().status !== "saved") return;
    controller.execute(
      { kind: "copy-node-to-board", mapId: found.map.id, id: found.node.id },
      `Copied ${found.node.title} to the idea board as an independent idea card.`,
    );
  });
  requiredElement(root, "[data-remove]").addEventListener("click", () => {
    const found = current();
    if (!found || editing) return;
    if (
      controller.execute(
        { kind: "remove-node", mapId: found.map.id, id: found.node.id },
        `Removed ${found.node.title} and its branches. They are in map trash.`,
      )
    )
      root.ownerDocument
        .querySelector<HTMLElement>(
          `[data-restore-node="${CSS.escape(found.node.id)}"]`,
        )
        ?.focus();
  });

  function renderParents(map: MindMap, node: MindMapNode): void {
    const inside = branchIds(map.nodes, node.id);
    const choices = map.nodes.filter(
      (item) => !inside.has(item.id) && item.id !== node.parentId,
    );
    const chosen = parent.value;
    parent.replaceChildren(
      ...choices.map((item) => new Option(item.title, item.id)),
    );
    if (choices.some((item) => item.id === chosen)) parent.value = chosen;
    if (!choices.length)
      parent.replaceChildren(
        new Option("No other node can hold this branch", ""),
      );
  }
  function render(snapshot: MindMapsSnapshot): void {
    const found = current();
    const map = controller.map();
    const draftNode =
      editing && map?.id === editing.mapId
        ? map.nodes.find((item) => item.id === editing?.nodeId)
        : undefined;
    const node = editing ? draftNode : found?.node;
    const orphaned =
      !!editing && (!draftNode || editing.bookId !== snapshot.bookId);
    requiredElement(root, "[data-none]").hidden = !!found || orphaned;
    requiredElement(root, "[data-editor]").hidden = !found && !orphaned;
    requiredElement(root, "[data-orphan]").textContent = orphaned
      ? "The node you were editing is no longer in this map. Restore its branch to save these changes, or download a recovery copy."
      : "";
    if (node && !editing) {
      title.value = node.title;
      body.value = node.body;
    }
    const isRoot = found?.node.parentId === null;
    setEditable(root, snapshot.editable && !!found);
    if (found) {
      renderParents(found.map, found.node);
      collapse.textContent = found.node.collapsed
        ? "Expand branch"
        : "Collapse branch";
      collapse.setAttribute("aria-expanded", String(!found.node.collapsed));
      collapse.disabled ||= !childNodes(found.map.nodes, found.node.id).length;
    }
    for (const control of [title, body])
      control.disabled = !snapshot.editable && !editing;
    branch.disabled = !snapshot.editable && !adding;
    requiredElement<HTMLButtonElement>(root, "[data-discard]").disabled =
      !editing;
    for (const selector of [
      "[data-move]",
      "[data-reparent]",
      "#node-parent",
      "[data-add-sibling]",
      "[data-remove]",
    ])
      for (const control of root.querySelectorAll<
        HTMLButtonElement | HTMLSelectElement
      >(selector))
        control.disabled ||= isRoot;
    requiredElement<HTMLButtonElement>(root, "[data-remove]").disabled ||=
      !!editing;
    requiredElement<HTMLButtonElement>(root, "[data-reparent]").disabled ||=
      !parent.value;
    requiredElement<HTMLButtonElement>(root, "[data-copy]").disabled ||=
      !!editing || snapshot.status !== "saved";
    links.render(snapshot, found?.map, found?.node);
  }
  return {
    render,
    hasUnsafeWork: () => !!editing || !!adding,
    recoveryDraft: () => ({
      nodeEdit: editing && { ...editing, title: title.value, body: body.value },
      newBranch: adding && { ...adding, title: branch.value },
    }),
    focusTitle: () => title.focus(),
  };
}
