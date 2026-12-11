import { requiredElement } from "./board-controller";
import { MAP_ZOOM, type MapViewport, type MindMap } from "./mind-map";
import { clampViewport } from "./mind-map-commands";
import type { MapController } from "./mind-map-controller";
import { NODE_SIZE, type PlacedNode } from "./mind-map-layout";

/** Screen pixels moved by one pan button press. */
const PAN_STEP = 120;
const PAN_BUTTONS = [
  ["left", "Pan left", PAN_STEP, 0],
  ["right", "Pan right", -PAN_STEP, 0],
  ["up", "Pan up", 0, PAN_STEP],
  ["down", "Pan down", 0, -PAN_STEP],
] as const;

export const VIEW_CONTROLS = `<div role="group" aria-label="Map view controls">${PAN_BUTTONS.map(
  ([key, label]) => `<button type="button" data-pan="${key}">${label}</button>`,
).join(
  "",
)}<button type="button" data-zoom="in">Zoom in</button><button type="button" data-zoom="out">Zoom out</button><button type="button" data-reset>Reset view</button> <span data-zoom-level aria-live="polite"></span></div>`;

interface Pan {
  pointerId: number;
  start: { x: number; y: number };
  origin: MapViewport;
}

/**
 * Pan and zoom for the canvas. Buttons are the keyboard equivalents of
 * dragging the background. A change is shown immediately and saved once,
 * when a gesture ends or a button is pressed, if this tab can edit; a
 * read-only tab pans locally.
 */
export function mountMapViewport(
  root: HTMLElement,
  viewportElement: HTMLElement,
  stage: HTMLElement,
  controller: MapController,
) {
  let viewport: MapViewport | undefined;
  let adopted = "";
  let pan: Pan | undefined;

  const apply = () => {
    if (!viewport) return;
    stage.style.transform = `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom / 100})`;
    requiredElement(root, "[data-zoom-level]").textContent =
      `Zoom ${viewport.zoom}%`;
  };
  const commit = (next: MapViewport, announcement: string) => {
    const map = controller.map();
    viewport = clampViewport(next);
    apply();
    if (map && controller.snapshot().editable)
      controller.execute(
        { kind: "set-viewport", mapId: map.id, viewport },
        announcement,
      );
    else controller.announce(announcement);
  };
  const zoomBy = (step: number) => {
    if (!viewport) return;
    const zoom = clampViewport({
      ...viewport,
      zoom: viewport.zoom + step,
    }).zoom;
    commit({ ...viewport, zoom }, `Zoom ${zoom}%.`);
  };
  for (const [direction, label, dx, dy] of PAN_BUTTONS)
    requiredElement(root, `[data-pan="${direction}"]`).addEventListener(
      "click",
      () => {
        if (viewport)
          commit(
            { ...viewport, x: viewport.x + dx, y: viewport.y + dy },
            `${label}.`,
          );
      },
    );
  requiredElement(root, '[data-zoom="in"]').addEventListener("click", () =>
    zoomBy(MAP_ZOOM.step),
  );
  requiredElement(root, '[data-zoom="out"]').addEventListener("click", () =>
    zoomBy(-MAP_ZOOM.step),
  );
  requiredElement(root, "[data-reset]").addEventListener("click", () =>
    commit({ x: 0, y: 0, zoom: MAP_ZOOM.initial }, "View reset."),
  );

  const cancel = (): boolean => {
    if (!pan) return false;
    viewport = pan.origin;
    pan = undefined;
    apply();
    return true;
  };
  viewportElement.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0 || pan || !viewport) return;
    if (event.target instanceof Element && event.target.closest("button"))
      return;
    viewportElement.setPointerCapture(event.pointerId);
    pan = {
      pointerId: event.pointerId,
      start: { x: event.clientX, y: event.clientY },
      origin: viewport,
    };
  });
  viewportElement.addEventListener("pointermove", (event) => {
    if (!pan || event.pointerId !== pan.pointerId) return;
    viewport = clampViewport({
      ...pan.origin,
      x: pan.origin.x + event.clientX - pan.start.x,
      y: pan.origin.y + event.clientY - pan.start.y,
    });
    apply();
  });
  viewportElement.addEventListener("pointerup", (event) => {
    if (!pan || event.pointerId !== pan.pointerId) return;
    const { origin } = pan;
    pan = undefined;
    if (viewport && (viewport.x !== origin.x || viewport.y !== origin.y))
      commit(viewport, "View moved.");
  });
  for (const type of ["pointercancel", "lostpointercapture"] as const)
    viewportElement.addEventListener(type, cancel);

  return {
    /** Adopt the saved viewport when the map opens or its saved value changes. */
    adopt(map: MindMap): void {
      const saved = JSON.stringify([map.id, map.viewport]);
      if (saved !== adopted && !pan) viewport = map.viewport;
      adopted = saved;
      apply();
    },
    scale: () => (viewport?.zoom ?? MAP_ZOOM.initial) / 100,
    /** Pan so a node is in view, without saving the change. */
    reveal(item: PlacedNode): void {
      if (!viewport) return;
      const scale = viewport.zoom / 100;
      const { clientWidth: width, clientHeight: height } = viewportElement;
      const left = item.x * scale + viewport.x;
      const top = item.y * scale + viewport.y;
      const inside =
        left >= 0 &&
        top >= 0 &&
        left + NODE_SIZE.width * scale <= width &&
        top + NODE_SIZE.height * scale <= height;
      if (inside || !width || !height) return;
      viewport = clampViewport({
        ...viewport,
        x: width / 2 - (item.x + NODE_SIZE.width / 2) * scale,
        y: height / 2 - (item.y + NODE_SIZE.height / 2) * scale,
      });
      apply();
    },
    cancel,
  };
}
