import { rendererFromMetadata } from "@maputnik/core";

export type MapSettingsTitleKey =
  | "Maplibre Settings"
  | "Mapbox Settings"
  | "OpenLayers Settings";

/**
 * 返回工具栏与调试弹窗共用的「地图设置」标题词条 key，按当前渲染器切换：
 * - OpenLayers → `OpenLayers Settings`（OpenLayers 设置）
 * - Mapbox GL JS（含 `mapboxgl@1.13` 等内联写法）→ `Mapbox Settings`（Mapbox 设置）
 * - MapLibre GL JS 或缺省 → `Maplibre Settings`（MapLibre 设置）
 */
export function mapSettingsTitleKey(renderer: unknown): MapSettingsTitleKey {
  const family = rendererFromMetadata({ "maputnik:renderer": renderer });
  if (family === "ol") return "OpenLayers Settings";
  if (family === "mapboxgl") return "Mapbox Settings";
  return "Maplibre Settings";
}
