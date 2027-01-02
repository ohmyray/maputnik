import type { StyleSpecificationWithId } from "@maputnik/core";
import { cloneJson, isPlainObject } from "@maputnik/core";

export const DEFAULT_MAP_CENTER: [number, number] = [113.3, 23.127];
export const DEFAULT_MAP_ZOOM = 12;
export const PREVIEW_BACKGROUND_LAYER_ID = "__preview-background";

/** 仅用于预览渲染的预览 ID ↔ 原始 ID 双向映射（全部使用 Map，避免再次触发原型同名键问题）。 */
export interface PreviewStyleIdMap {
  readonly sourceToPreview: Map<string, string>;
  readonly sourceByPreview: Map<string, string>;
  readonly layerToPreview: Map<string, string>;
  readonly layerByPreview: Map<string, string>;
}

export interface RemappedPreviewStyle {
  readonly style: StyleSpecificationWithId;
  readonly ids: PreviewStyleIdMap;
}

/** 创建空的 ID 映射。 */
export function createEmptyPreviewStyleIdMap(): PreviewStyleIdMap {
  return {
    sourceToPreview: new Map(),
    sourceByPreview: new Map(),
    layerToPreview: new Map(),
    layerByPreview: new Map(),
  };
}

/**
 * MapLibre / Mapbox / OpenLayers（ol-mapbox-style）内部以普通对象保存 source 与 layer；
 * `__proto__`、`constructor`、`toString` 等 Object.prototype 同名 ID 会命中原型属性而不是
 * 自身条目，导致预览报错（如 `loadData is not a function`、`hasTransition is not a function`、
 * `e.then is not a function`）。这里只对这类 ID 做确定性重映射，普通样式原样返回。
 */
export function isUnsafePreviewObjectId(id: unknown): id is string {
  return typeof id === "string" && Object.prototype.hasOwnProperty.call(Object.prototype, id);
}

function makeSafePreviewId(kind: "source" | "layer", id: string, used: Set<string>): string {
  const base = `__maputnik_${kind}_${encodeURIComponent(id).replace(/%/g, "_")}`;
  let candidate = base;
  let suffix = 1;
  while (used.has(candidate)) {
    candidate = `${base}_${suffix++}`;
  }
  used.add(candidate);
  return candidate;
}

/** 把样式副本中的不安全 source / layer ID 重映射为安全 ID，并返回双向映射。 */
export function remapPreviewStyleIds(style: StyleSpecificationWithId): RemappedPreviewStyle {
  const rawSources = (isPlainObject(style.sources) ? style.sources : {}) as Record<string, any>;
  const rawLayers = Array.isArray(style.layers) ? style.layers : [];
  const ids = createEmptyPreviewStyleIdMap();

  const usedSourceIds = new Set<string>(Object.keys(rawSources));
  for (const sourceId of Object.keys(rawSources)) {
    if (!isUnsafePreviewObjectId(sourceId)) continue;
    const previewId = makeSafePreviewId("source", sourceId, usedSourceIds);
    ids.sourceToPreview.set(sourceId, previewId);
    ids.sourceByPreview.set(previewId, sourceId);
  }
  const usedLayerIds = new Set<string>(
    rawLayers.map(layer => layer?.id).filter((id): id is string => typeof id === "string"),
  );
  for (const layer of rawLayers) {
    const layerId = layer?.id;
    if (!isUnsafePreviewObjectId(layerId) || ids.layerToPreview.has(layerId)) continue;
    const previewId = makeSafePreviewId("layer", layerId, usedLayerIds);
    ids.layerToPreview.set(layerId, previewId);
    ids.layerByPreview.set(previewId, layerId);
  }

  if (ids.sourceToPreview.size === 0 && ids.layerToPreview.size === 0) {
    return { style, ids };
  }

  let nextSources: Record<string, any> | undefined;
  if (ids.sourceToPreview.size > 0) {
    nextSources = {};
    for (const [sourceId, source] of Object.entries(rawSources)) {
      const previewId = ids.sourceToPreview.get(sourceId) ?? sourceId;
      Object.defineProperty(nextSources, previewId, {
        value: source,
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }
  }

  // 即使没有不安全图层 ID，只要 source ID 被重映射，也必须重建图层以重写 layer.source 引用
  let nextLayers: any[] | undefined;
  if (ids.layerToPreview.size > 0 || ids.sourceToPreview.size > 0) {
    nextLayers = rawLayers.map(layer => {
      const nextLayer = { ...(layer as any) };
      if (typeof nextLayer.id === "string") {
        nextLayer.id = ids.layerToPreview.get(nextLayer.id) ?? nextLayer.id;
      }
      if (typeof nextLayer.source === "string") {
        nextLayer.source = ids.sourceToPreview.get(nextLayer.source) ?? nextLayer.source;
      }
      return nextLayer;
    });
  }

  return {
    style: {
      ...(style as any),
      ...(nextSources ? { sources: nextSources } : {}),
      ...(nextLayers ? { layers: nextLayers } : {}),
    } as StyleSpecificationWithId,
    ids,
  };
}

/**
 * 生成交给地图渲染的预览样式：在用户样式副本上补齐「空图层时的背景层」，
 * 不修改 StyleService 持有的原始样式对象。
 */
export function buildPreviewStyle(
  style: StyleSpecificationWithId,
  backgroundColor = "#eef2f6",
): StyleSpecificationWithId {
  const preview = cloneJson(style) as any;
  // 地图引擎只接受 version: 8；校验错误存在时通常已由 buildDirtyStyle 兜底，
  // 这里再兜底一次以防直接调用方传入畸形版本号导致整份预览被拒绝。
  preview.version = 8;
  if (
    !Array.isArray(preview.center)
    || preview.center.length !== 2
    || !preview.center.every((value: unknown) => typeof value === "number" && Number.isFinite(value))
  ) {
    delete preview.center;
  }
  for (const key of ["zoom", "bearing", "pitch"] as const) {
    if (typeof preview[key] !== "number" || !Number.isFinite(preview[key])) delete preview[key];
  }
  if (!isPlainObject(preview.sources)) {
    preview.sources = {};
  } else {
    preview.sources = Object.fromEntries(
      Object.entries(preview.sources).filter(([, source]) => isPlainObject(source)),
    );
  }
  const validSourceIds = new Set(Object.keys(preview.sources));
  const rawLayers: any[] = Array.isArray(preview.layers) ? preview.layers : [];
  preview.layers = rawLayers.filter((layer) => {
    if (!isPlainObject(layer)) return false;
    if (layer.type === "background") return true;
    return typeof layer.type === "string"
      && typeof layer.source === "string"
      && validSourceIds.has(layer.source);
  });
  if (preview.layers.length === 0) {
    preview.layers = [
      {
        id: PREVIEW_BACKGROUND_LAYER_ID,
        type: "background",
        paint: { "background-color": backgroundColor },
      },
    ];
  }
  return preview as StyleSpecificationWithId;
}
