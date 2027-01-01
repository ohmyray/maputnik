export type ModalName =
  | "settings"
  | "sources"
  | "open"
  | "export"
  | "addLayer"
  | "globalState"
  | "shortcuts"
  | "debug"
  | "codeEditor";

export type MapViewMode =
  | "map"
  | "inspect"
  | "filter-achromatopsia"
  | "filter-deuteranopia"
  | "filter-protanopia"
  | "filter-tritanopia";

export const MAP_VIEW_OPTIONS: Array<{
  id: MapViewMode;
  group: "general" | "color-accessibility";
  /** 对应中文词典 key，与 React 版 AppToolbar 的视图选项保持一致。 */
  labelKey: string;
}> = [
  { id: "map", group: "general", labelKey: "Map" },
  { id: "inspect", group: "general", labelKey: "Inspect" },
  { id: "filter-deuteranopia", group: "color-accessibility", labelKey: "Deuteranopia filter" },
  { id: "filter-protanopia", group: "color-accessibility", labelKey: "Protanopia filter" },
  { id: "filter-tritanopia", group: "color-accessibility", labelKey: "Tritanopia filter" },
  { id: "filter-achromatopsia", group: "color-accessibility", labelKey: "Achromatopsia filter" },
];

export function isMapViewMode(value: string | null): value is MapViewMode {
  return MAP_VIEW_OPTIONS.some(option => option.id === value);
}

export function filterNameForView(view: MapViewMode): string | null {
  return view.startsWith("filter-") ? view.slice("filter-".length) : null;
}

/** 聚焦当前渲染器的地图交互面；OpenLayers 的 viewport 本身不可聚焦时回退到外层地图容器。 */
export function focusMapSurface(): void {
  if (typeof document === "undefined") return;
  for (const selector of [".maplibregl-canvas", ".mapboxgl-canvas", ".mut-map-preview__canvas", ".ol-viewport"]) {
    const element = document.querySelector<HTMLElement>(selector);
    if (!element) continue;
    element.focus();
    if (document.activeElement === element) return;
  }
  document.querySelector<HTMLElement>("#skip-target-map")?.focus();
}