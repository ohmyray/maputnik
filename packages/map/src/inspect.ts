import type { LayerSpecification, StyleSpecification } from "maplibre-gl";
import { isPlainObject } from "@maputnik/core";
import type { StyleSpecificationWithId } from "@maputnik/core";

export const INSPECT_BACKGROUND_LAYER_ID = "__inspect-background";
export const INSPECT_HIGHLIGHT_SUFFIX = "__highlight";

const PALETTE = [
  "#e6194b", "#3cb44b", "#4363d8", "#f58231", "#911eb4",
  "#46f0f0", "#f032e6", "#bcf60c", "#fabebe", "#008080",
  "#e6beff", "#9a6324", "#800000", "#808000", "#000075",
  "#ffd8b1", "#a9a9a9", "#ff7f50", "#20b2aa", "#9370db",
];

/** 由图层 id 推导稳定的检查器颜色（同 id 永远同色）。 */
export function featureColor(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = ((hash << 5) - hash + id.charCodeAt(i)) | 0;
  }
  return PALETTE[Math.abs(hash) % PALETTE.length];
}

function baseInspectLayer(layer: LayerSpecification, id: string, color: string, highlight = false): LayerSpecification | null {
  const layerAny = layer as any;
  const common: any = {
    id,
    source: layerAny.source,
    "source-layer": layerAny["source-layer"],
  };
  if (layerAny.filter !== undefined) common.filter = layerAny.filter;
  if (layerAny.minzoom !== undefined) common.minzoom = layerAny.minzoom;
  if (layerAny.maxzoom !== undefined) common.maxzoom = layerAny.maxzoom;
  if (!common.source) return null;

  switch (layer.type) {
    case "fill":
    case "fill-extrusion":
      return {
        ...common,
        type: "fill",
        paint: {
          "fill-color": color,
          "fill-opacity": highlight ? 0.45 : 0.55,
          "fill-outline-color": highlight ? "#ffffff" : "#111111",
        },
      } as LayerSpecification;
    case "line":
      return {
        ...common,
        type: "line",
        paint: {
          "line-color": color,
          "line-width": highlight ? 4 : 2,
          "line-opacity": 0.9,
        },
      } as LayerSpecification;
    case "circle":
    case "heatmap":
    case "symbol":
      return {
        ...common,
        type: "circle",
        paint: {
          "circle-color": color,
          "circle-radius": highlight ? 6 : 4,
          "circle-opacity": 0.85,
          "circle-stroke-color": "#111111",
          "circle-stroke-width": 1,
        },
      } as LayerSpecification;
    default:
      return null;
  }
}

/**
 * 构造检查器（inspect）视图样式：深色背景 + 每个非栅格图层按几何类型重新着色成
 * fill / line / circle，选中图层额外叠加一层高亮图层。纯函数，便于测试。
 */
export function buildInspectStyle(
  original: StyleSpecificationWithId | StyleSpecification,
  highlightedLayer?: LayerSpecification,
): StyleSpecificationWithId {
  const sources: Record<string, any> = {};
  const rawSources = isPlainObject(original.sources) ? original.sources : {};
  for (const [sourceId, source] of Object.entries(rawSources)) {
    if (isPlainObject(source) && source.type !== "raster" && source.type !== "raster-dem") {
      Object.defineProperty(sources, sourceId, { value: source, enumerable: true, writable: true, configurable: true });
    }
  }

  const layers: LayerSpecification[] = [
    {
      id: INSPECT_BACKGROUND_LAYER_ID,
      type: "background",
      paint: { "background-color": "#1c1f24" },
    } as LayerSpecification,
  ];

  const originalLayers = Array.isArray((original as any).layers) ? (original as any).layers : [];
  for (const layer of originalLayers) {
    if (!layer || typeof layer !== "object" || typeof (layer as any).id !== "string") continue;
    const sourceId = (layer as any).source;
    if (typeof sourceId !== "string" || !Object.prototype.hasOwnProperty.call(sources, sourceId)) continue;
    const color = featureColor(layer.id);
    const converted = baseInspectLayer(layer, layer.id, color);
    if (converted) layers.push(converted);
  }

  if (
    highlightedLayer
    && typeof highlightedLayer === "object"
    && typeof (highlightedLayer as any).id === "string"
    && highlightedLayer.type !== "background"
    && highlightedLayer.type !== "raster"
    && typeof (highlightedLayer as any).source === "string"
    && Object.prototype.hasOwnProperty.call(sources, (highlightedLayer as any).source)
  ) {
    const highlight = baseInspectLayer(
      highlightedLayer,
      `${highlightedLayer.id}${INSPECT_HIGHLIGHT_SUFFIX}`,
      "#ffd400",
      true,
    );
    if (highlight) layers.push(highlight);
  }

  return {
    ...original,
    version: 8,
    sources,
    layers,
  } as StyleSpecificationWithId;
}

/** 把检查器高亮图层的 id 还原为原图层 id。 */
export function normalizeInspectLayerId(layerId: string): string {
  return layerId.endsWith(INSPECT_HIGHLIGHT_SUFFIX)
    ? layerId.slice(0, -INSPECT_HIGHLIGHT_SUFFIX.length)
    : layerId;
}

export type InspectFeatureGroup = {
  sourceLayer: string;
  features: Array<{ feature: Record<string, any>; layerId: string; count: number }>;
};

/** 按 source-layer 分组并按 (source-layer + properties) 去重，供图层弹窗与要素属性弹窗使用。 */
export function groupInspectFeatures(features: Array<Record<string, any>>): InspectFeatureGroup[] {
  const groups = new Map<string, InspectFeatureGroup>();
  const seen = new Map<string, { group: InspectFeatureGroup; index: number; count: number }>();

  for (const feature of features) {
    const layerId = normalizeInspectLayerId(String(feature.layerId ?? ""));
    const sourceLayer = String(feature.sourceLayer ?? feature.source ?? "");
    let group = groups.get(sourceLayer);
    if (!group) {
      group = { sourceLayer, features: [] };
      groups.set(sourceLayer, group);
    }
    const dedupeKey = `${sourceLayer}::${JSON.stringify(feature.properties ?? {})}`;
    const existing = seen.get(dedupeKey);
    if (existing) {
      existing.count++;
      existing.group.features[existing.index].count = existing.count;
      continue;
    }
    const entry = { feature, layerId, count: 1 };
    seen.set(dedupeKey, { group, index: group.features.length, count: 1 });
    group.features.push(entry);
  }

  return [...groups.values()];
}