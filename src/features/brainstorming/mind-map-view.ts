import { requiredElement } from "./board-controller";
import { rootNode } from "./mind-map";
import type { MindMapAction } from "./content";
import type {
  MapController,
  MindMapPorts,
  MindMapsSnapshot,
} from "./mind-map-controller";
import { mountMapCanvas } from "./mind-map-canvas";
import { mountMapManager } from "./mind-map-maps";
import { mountNodePanel } from "./mind-map-node-panel";
import { mountMapOutline } from "./mind-map-outline";
import { mountMapTrash } from "./mind-map-trash-view";

export interface MindMapView {
  render(): void;
  hasUnsafeWork(): boolean;
  /** Unsubmitted map text, tagged with the book, map and node it belongs to. */
  recoveryDraft(): unknown;
  dispose(): void;
}

const STATUS = {
  saved: "Mind maps saved",
  unsaved: "Mind map changes not saved yet",
  saving: "Saving mind maps…",
  failed: "Mind map save failed",
} as const;

/**
 * Named mind maps inside the writing workspace, with a visual map and an
 * equivalent outline. It reads the session through injected ports and sends
 * validated commands; it never touches storage. A rendering failure is
 * contained here so manuscript and recovery controls stay usable.
 */
export function mountMindMapView(
  root: HTMLElement,
  ports: MindMapPorts,
): MindMapView {
  root.innerHTML = `<div data-mind-maps><h2 id="mind-maps-heading" tabindex="-1">Mind maps</h2>
    <p data-ownership></p>
    <p><span data-save-status></span> <button type="button" data-retry hidden>Retry saving mind maps</button></p><p data-save-error></p>
    <p data-map-error role="alert"></p><p class="visually-hidden" aria-live="polite" data-announce></p>
    <div data-manager></div><p data-empty></p>
    <div data-map-presentations><div role="group" aria-label="Mind map presentation"><button type="button" data-view="map" aria-pressed="true">Map view</button><button type="button" data-view="outline" aria-pressed="false">Outline view</button></div>
    <div data-canvas></div><div data-outline hidden></div></div>
    <div class="idea-board-panels"><section data-node-panel aria-labelledby="selected-node-heading"></section><section data-map-trash></section></div></div>
    <div data-map-fallback hidden><h2>The mind maps could not be displayed</h2><p>Your saved maps are unchanged and your writing remains available. Download a recovery copy, then retry.</p><button type="button" data-map-retry>Retry mind maps</button></div>`;
  const element = (selector: string) => requiredElement(root, selector);
  let current: MindMapsSnapshot = ports.read();
  let mapId: string | undefined;
  let selected: string | undefined;
  let view: "map" | "outline" = "map";
  const say = (target: string, message: string) => {
    element(target).textContent = message;
  };
  const openMap = () =>
    current.mindMaps.maps.find((map) => map.id === mapId) ??
    current.mindMaps.maps[0];
  const controller: MapController = {
    snapshot: () => current,
    map: openMap,
    openMap(id) {
      if (panel.hasUnsafeWork()) {
        say(
          "[data-map-error]",
          "Save or discard your changes to the selected node first.",
        );
        return;
      }
      mapId = id;
      selected = undefined;
      render();
    },
    selectedNodeId: () => selected,
    selectNode(id, focus = false) {
      if (panel.hasUnsafeWork() && id !== selected) {
        say(
          "[data-map-error]",
          "Save or discard your changes to the selected node first.",
        );
        return false;
      }
      selected = id;
      render();
      canvas.reveal(id);
      if (focus) controller.focusNode(id);
      return true;
    },
    execute(command: MindMapAction, announcement: string) {
      try {
        if (!ports.read().editable)
          throw new Error(
            "Read-only. Take editing control to change mind maps; your entered text is retained.",
          );
        if (
          command.kind === "copy-node-to-board" &&
          ports.read().status !== "saved"
        )
          throw new Error(
            "Save or retry your pending changes before copying another card.",
          );
        const result = ports.run(command);
        say("[data-map-error]", "");
        say("[data-announce]", announcement);
        ports.scheduleSave();
        return result;
      } catch (error) {
        say(
          "[data-map-error]",
          error instanceof Error
            ? error.message
            : "The mind map change failed. Your maps are unchanged.",
        );
        return undefined;
      }
    },
    announce: (message) => say("[data-announce]", message),
    focusNode(id) {
      const presentation = view === "map" ? "[data-canvas]" : "[data-outline]";
      element(presentation)
        .querySelector<HTMLElement>(`[data-node-id="${CSS.escape(id)}"]`)
        ?.focus();
    },
    draftChanged: () => ports.draftChanged(),
  };
  const manager = mountMapManager(element("[data-manager]"), controller);
  const canvas = mountMapCanvas(element("[data-canvas]"), controller);
  const panel = mountNodePanel(element("[data-node-panel]"), controller);
  const outline = mountMapOutline(element("[data-outline]"), controller, () =>
    panel.focusTitle(),
  );
  const trash = mountMapTrash(element("[data-map-trash]"), controller);

  function renderParts(): void {
    current = ports.read();
    const map = openMap();
    mapId = map?.id;
    if (
      selected &&
      !map?.nodes.some((node) => node.id === selected) &&
      !panel.hasUnsafeWork()
    )
      selected = undefined;
    if (!selected && map) selected = rootNode(map)?.id;
    const { editable, status, error } = current;
    say(
      "[data-ownership]",
      editable ? "" : "Read-only. Take editing control to change mind maps.",
    );
    say("[data-save-status]", STATUS[status]);
    element("[data-retry]").hidden = status !== "failed" || !editable;
    say(
      "[data-save-error]",
      status === "failed" && error
        ? `${error} Your mind map changes are kept.`
        : "",
    );
    say(
      "[data-empty]",
      map
        ? ""
        : "No mind maps yet. Create one with a name and a central topic to start exploring an idea.",
    );
    element("[data-map-presentations]").hidden = !map;
    for (const button of root.querySelectorAll<HTMLButtonElement>(
      "[data-view]",
    ))
      button.setAttribute("aria-pressed", String(button.dataset.view === view));
    for (const part of [manager, canvas, outline, panel, trash])
      part.render(current);
    element("[data-canvas]").hidden = view !== "map" || !map;
    element("[data-outline]").hidden = view !== "outline" || !map;
  }
  function render(): void {
    try {
      renderParts();
      element("[data-mind-maps]").hidden = false;
      element("[data-map-fallback]").hidden = true;
    } catch (error) {
      canvas.cancel();
      console.error(
        "Mind maps failed",
        error instanceof Error ? error.name : "Unknown error",
      );
      element("[data-mind-maps]").hidden = true;
      element("[data-map-fallback]").hidden = false;
    }
  }
  for (const button of root.querySelectorAll<HTMLButtonElement>("[data-view]"))
    button.addEventListener("click", () => {
      view = button.dataset.view === "outline" ? "outline" : "map";
      render();
      if (selected) controller.focusNode(selected);
    });
  element("[data-retry]").addEventListener("click", () => ports.retry());
  element("[data-map-retry]").addEventListener("click", render);
  render();
  return {
    render,
    hasUnsafeWork: () => [manager, panel].some((part) => part.hasUnsafeWork()),
    recoveryDraft: () => ({
      bookId: current.bookId,
      maps: manager.recoveryDraft(),
      node: panel.recoveryDraft(),
    }),
    dispose: () => canvas.dispose(),
  };
}
