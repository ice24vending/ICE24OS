import { Map, Marker, setWorkerUrl } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

export type Point = [longitude: number, latitude: number];
const steps = [1, 10, 100, 1000];
const directions = {
  ArrowLeft: [-1, 0, "oeste"],
  ArrowRight: [1, 0, "este"],
  ArrowUp: [0, 1, "norte"],
  ArrowDown: [0, -1, "sur"],
} as const;

export function mountMap(
  host: HTMLElement,
  editable: boolean,
  initial: Point | null,
  events: {
    ready: () => void;
    fail: () => void;
    move: (point: Point) => void;
    announce: (text: string) => void;
    scale: (meters: number) => void;
  },
) {
  setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);
  // MapLibre owns this subtree. Move it intact between the page and the dialog.
  const container = document.createElement("div");
  host.append(container);
  const map = new Map({
    container,
    style: "https://tiles.openfreemap.org/styles/liberty",
    center: initial ?? [-102, 23.5],
    zoom: initial ? 15 : Math.max(1, Math.min(3.2, Math.log2(container.clientWidth / 52))),
    cooperativeGestures: !host.closest('[role="dialog"]'),
    attributionControl: false,
    dragRotate: false,
    touchPitch: false,
    maxPitch: 0,
    pitchWithRotate: false,
    renderWorldCopies: false,
    locale: {
      "Map.Title": "Mapa de la sucursal",
      "Marker.Title": "Pin de la sucursal",
      "CooperativeGesturesHandler.WindowsHelpText": "Usa Ctrl y la rueda para cambiar el zoom",
      "CooperativeGesturesHandler.MacHelpText": "Usa ⌘ y la rueda para cambiar el zoom",
      "CooperativeGesturesHandler.MobileHelpText": "Usa dos dedos para mover el mapa",
    },
    transformRequest: (url) => ({ url, credentials: "same-origin", referrerPolicy: "no-referrer" }),
  });
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  let loaded = false;
  map.on("error", (event) => {
    if (!loaded && !("tile" in event) && !("coord" in event)) events.fail();
  });
  map.once("load", () => {
    loaded = true;
    events.ready();
  });
  map.on("webglcontextlost", events.fail);
  const element = document.createElement("div");
  element.className = "branch-pin";
  element.setAttribute("role", editable ? "application" : "img");
  element.setAttribute(
    "aria-label",
    editable ? "Pin de la sucursal. Muévelo con las flechas." : "Pin de la sucursal",
  );
  const marker = new Marker({ element, draggable: editable, anchor: "bottom" });
  let index = 2;
  let placed = false;
  const place = (point: Point) => {
    marker.setLngLat(point);
    if (!placed) marker.addTo(map);
    placed = true;
  };
  const propose = (point: Point) => {
    place(point);
    events.move(point);
    element.focus({ preventScroll: true });
  };
  if (editable) {
    map.on("click", (event) => {
      if (!element.contains(event.originalEvent.target as Node)) propose(event.lngLat.toArray());
    });
    marker.on("dragend", () => propose(marker.getLngLat().toArray()));
    element.tabIndex = 0;
    element.onkeydown = (event) => {
      if (event.key === "PageUp" || event.key === "PageDown") {
        event.preventDefault();
        index = Math.min(steps.length - 1, Math.max(0, index + (event.key === "PageUp" ? 1 : -1)));
        events.scale(steps[index]!);
        return;
      }
      if (!Object.hasOwn(directions, event.key)) return;
      event.preventDefault();
      const [dx, dy, name] = directions[event.key as keyof typeof directions];
      const { lat, lng } = marker.getLngLat();
      const meters = steps[index]!;
      const degrees = ((meters / 6371008.8) * 180) / Math.PI;
      const next: Point = [
        lng + (dx * degrees) / Math.cos((lat * Math.PI) / 180),
        lat + dy * degrees,
      ];
      if (Math.abs(next[0]) > 180 || Math.abs(next[1]) > 90) {
        events.announce("Llegaste al límite del mapa.");
        return;
      }
      propose(next);
      map.jumpTo({ center: next });
      events.announce(`Te moviste ${meters} ${meters === 1 ? "metro" : "metros"} al ${name}.`);
    };
  }
  return {
    relocate(target: HTMLElement, expanded: boolean) {
      target.append(container);
      if (expanded) map.cooperativeGestures.disable();
      else map.cooperativeGestures.enable();
      map.resize();
    },
    sync(point: Point | null) {
      if (point) {
        if (placed && marker.getLngLat().lng === point[0] && marker.getLngLat().lat === point[1])
          return;
        place(point);
        map.jumpTo({ center: point, zoom: 15 });
      } else {
        marker.remove();
        placed = false;
      }
    },
    center: () => propose(map.getCenter().toArray()),
    zoom: (delta: number) => map.jumpTo({ zoom: map.getZoom() + delta }),
    destroy() {
      marker.remove();
      map.remove();
      container.remove();
    },
  };
}
