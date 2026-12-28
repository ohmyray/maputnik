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
  | "filter-protanopia"
  | "filter-deuteranopia"
  | "filter-tritanopia";

export const MAP_VIEW_OPTIONS: Array<{ id: MapViewMode; group: "general" | "color-accessibility"; label: string }> = [
  { id: "map", group: "general", label: "地图 (Map)" },
  { id: "inspect", group: "general", label: "检查器 (Inspect)" },
  { id: "filter-deuteranopia", group: "color-accessibility", label: "绿色盲滤镜 (Deuteranopia)" },
  { id: "filter-protanopia", group: "color-accessibility", label: "红色盲滤镜 (Protanopia)" },
  { id: "filter-tritanopia", group: "color-accessibility", label: "蓝色盲滤镜 (Tritanopia)" },
  { id: "filter-achromatopsia", group: "color-accessibility", label: "全色盲滤镜 (Achromatopsia)" },
];

export function isMapViewMode(value: string | null): value is MapViewMode {
  return MAP_VIEW_OPTIONS.some(option => option.id === value);
}

export function filterNameForView(view: MapViewMode): string | null {
  return view.startsWith("filter-") ? view.slice("filter-".length) : null;
}