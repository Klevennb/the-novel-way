import { requiredElement, setEditable } from "./board-controller";
import type {
  MapController,
  MapPart,
  MindMapsSnapshot,
} from "./mind-map-controller";

/**
 * Choosing, creating, renaming and removing maps. Typed names are drafts
 * bound to their book (and, for renames, their map) until submitted.
 */
export function mountMapManager(
  root: HTMLElement,
  controller: MapController,
): MapPart {
  root.innerHTML = `<p><label for="map-choice">Open mind map</label> <select id="map-choice" data-always></select></p>
    <form data-new-map><fieldset><legend>New mind map</legend>
    <label for="new-map-name">New map name</label><input id="new-map-name" required>
    <label for="new-map-topic">Central topic</label><input id="new-map-topic" placeholder="Defaults to the map name">
    <button data-main>Create map</button></fieldset></form>
    <form data-rename-map><label for="map-name">Map name</label><input id="map-name" required>
    <button data-main>Rename map</button><button type="button" data-discard>Discard name change</button>
    <button type="button" data-remove-map>Remove map</button></form>`;
  const choice = requiredElement<HTMLSelectElement>(root, "#map-choice");
  const newName = requiredElement<HTMLInputElement>(root, "#new-map-name");
  const newTopic = requiredElement<HTMLInputElement>(root, "#new-map-topic");
  const name = requiredElement<HTMLInputElement>(root, "#map-name");
  const renameForm = requiredElement(root, "[data-rename-map]");
  let creating: { bookId: string } | undefined;
  let renaming: { bookId: string; mapId: string } | undefined;

  choice.addEventListener("change", () => {
    if (renaming) {
      choice.value = renaming.mapId;
      controller.announce("Save or discard the map name change first.");
      return;
    }
    controller.openMap(choice.value);
  });
  requiredElement(root, "[data-new-map]").addEventListener("input", () => {
    creating =
      newName.value || newTopic.value
        ? { bookId: controller.snapshot().bookId }
        : undefined;
    controller.draftChanged();
  });
  requiredElement(root, "[data-new-map]").addEventListener(
    "submit",
    (event) => {
      event.preventDefault();
      const result = controller.execute(
        { kind: "create-map", name: newName.value, topic: newTopic.value },
        `Created mind map ${newName.value.trim()}.`,
      );
      if (!result?.createdId) return;
      newName.value = "";
      newTopic.value = "";
      creating = undefined;
      controller.draftChanged();
      controller.openMap(result.createdId);
      const root = controller.map()?.nodes[0];
      if (root) controller.selectNode(root.id, true);
    },
  );
  name.addEventListener("input", () => {
    const map = controller.map();
    if (!renaming && map)
      renaming = { bookId: controller.snapshot().bookId, mapId: map.id };
    controller.draftChanged();
  });
  renameForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!renaming) return;
    if (renaming.bookId !== controller.snapshot().bookId) {
      controller.announce(
        "This name belongs to another book. Download a recovery copy before continuing.",
      );
      return;
    }
    const done = controller.execute(
      { kind: "rename-map", mapId: renaming.mapId, name: name.value },
      `Renamed map to ${name.value.trim()}.`,
    );
    if (!done) return;
    renaming = undefined;
    controller.draftChanged();
  });
  requiredElement(root, "[data-discard]").addEventListener("click", () => {
    renaming = undefined;
    controller.draftChanged();
    render(controller.snapshot());
    name.focus();
  });
  requiredElement(root, "[data-remove-map]").addEventListener("click", () => {
    const map = controller.map();
    if (!map || renaming) return;
    if (
      controller.execute(
        { kind: "remove-map", mapId: map.id },
        `Removed map ${map.name}. It is in map trash with all of its branches.`,
      )
    )
      root.ownerDocument
        .querySelector<HTMLElement>(
          `[data-restore-map="${CSS.escape(map.id)}"]`,
        )
        ?.focus();
  });

  function render(snapshot: MindMapsSnapshot): void {
    const map = controller.map();
    const maps = snapshot.mindMaps.maps;
    choice.replaceChildren(
      ...(maps.length
        ? maps.map((item) => new Option(item.name, item.id))
        : [new Option("No mind maps yet", "")]),
    );
    choice.value = map?.id ?? "";
    choice.disabled = !maps.length;
    setEditable(root, snapshot.editable);
    for (const control of [newName, newTopic])
      control.disabled = !snapshot.editable && !creating;
    const target = renaming
      ? snapshot.mindMaps.maps.find((item) => item.id === renaming?.mapId)
      : map;
    renameForm.hidden = !map && !renaming;
    if (!renaming) name.value = map?.name ?? "";
    name.disabled = !snapshot.editable && !renaming;
    requiredElement<HTMLButtonElement>(root, "[data-discard]").disabled =
      !renaming;
    requiredElement<HTMLButtonElement>(root, "[data-remove-map]").disabled =
      !snapshot.editable || !target || !!renaming;
  }
  return {
    render,
    hasUnsafeWork: () => !!creating || !!renaming,
    recoveryDraft: () => ({
      newMap: creating && {
        ...creating,
        name: newName.value,
        topic: newTopic.value,
      },
      rename: renaming && { ...renaming, name: name.value },
    }),
  };
}
