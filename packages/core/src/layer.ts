import { styleSpec } from "./spec";
import { cloneJson, isPlainObject } from "./helpers";
import type { SourceWithLayers, StyleLayer } from "./types";

/**
 * 不支持 source-layer 的图层类型。
 * heatmap 在 vector 源上必须提供 source-layer（style-spec 校验要求），因此不在此列表中；
 * 使用 GeoJSON 源时 source-layer 可留空并由 createLayer 省略。
 */
export const NON_SOURCE_LAYERS = ["background", "raster", "hillshade", "color-relief"];

/**
 * 复制属性分组（paint / layout / metadata 等）为普通对象；
 * 分组为字符串、数组、`null` 或原始值时不能直接展开，否则字符串/数组下标会变成
 * `"0"`、`"1"` 等未知属性并污染用户样式，这里回退为空对象再写入新属性。
 */
function copyPropertyGroup(value: unknown): Record<string, any> {
  return isPlainObject(value) ? { ...value } : {};
}

/**
 * 修改图层类型，同时清理新类型不再支持的 paint/layout 属性；
 * 切换为 background 时移除 source / source-layer / filter。
 */
export function changeType(layer: StyleLayer, newType: string): StyleLayer {
  const changedPaintProps: Record<string, any> = copyPropertyGroup((layer as any).paint);
  const paintAllowed = (styleSpec[`paint_${newType}`] || {}) as Record<string, any>;
  Object.keys(changedPaintProps).forEach((propertyName) => {
    if (!(propertyName in paintAllowed)) {
      delete changedPaintProps[propertyName];
    }
  });

  const changedLayoutProps: Record<string, any> = copyPropertyGroup((layer as any).layout);
  const layoutAllowed = (styleSpec[`layout_${newType}`] || {}) as Record<string, any>;
  Object.keys(changedLayoutProps).forEach((propertyName) => {
    if (!(propertyName in layoutAllowed)) {
      delete changedLayoutProps[propertyName];
    }
  });

  const changedLayer: Record<string, any> = {
    ...layer,
    paint: changedPaintProps,
    layout: changedLayoutProps,
    type: newType,
  };

  if (newType === "background") {
    delete changedLayer.source;
    delete changedLayer["source-layer"];
    delete changedLayer.filter;
  }

  return changedLayer as StyleLayer;
}

/**
 * 修改图层属性：属于 paint/layout 分组时修改对应分组，`group` 为 null 时修改图层顶层字段。
 * `newValue === undefined` 表示删除该属性，分组删空后连同分组一起移除。
 */
export function changeProperty(
  layer: StyleLayer,
  group: keyof StyleLayer | null,
  property: string,
  newValue: any,
): StyleLayer {
  if (newValue === undefined) {
    if (group) {
      const nextGroup = copyPropertyGroup((layer as any)[group]);
      delete nextGroup[property];
      const newLayer: any = { ...layer };
      if (Object.keys(nextGroup).length < 1) {
        delete newLayer[group];
      } else {
        newLayer[group] = nextGroup;
      }
      return newLayer;
    } else {
      const newLayer: any = { ...layer };
      delete newLayer[property];
      return newLayer;
    }
  } else {
    if (group) {
      return {
        ...layer,
        [group]: {
          ...copyPropertyGroup((layer as any)[group]),
          [property]: newValue,
        },
      } as StyleLayer;
    } else {
      return {
        ...layer,
        [property]: newValue,
      } as StyleLayer;
    }
  }
}

function isLayerObject(layer: unknown): layer is StyleLayer {
  return layer !== null && typeof layer === "object" && !Array.isArray(layer);
}

function layerIdOf(layer: unknown): unknown {
  return isLayerObject(layer) ? (layer as any).id : undefined;
}

export function layerPrefix(name: unknown): string {
  if (typeof name !== "string") return "";
  return name.replace(" ", "-").replace("_", "-").split("-")[0];
}

export function findClosestCommonPrefix(layers: StyleLayer[], idx: number): number {
  if (idx < 0 || idx >= layers.length) return idx;
  const currentLayerPrefix = layerPrefix(layerIdOf(layers[idx]));
  let closestIdx = idx;
  for (let i = idx; i > 0; i--) {
    const previousLayerPrefix = layerPrefix(layerIdOf(layers[i - 1]));
    if (previousLayerPrefix === currentLayerPrefix) {
      closestIdx = i - 1;
    } else {
      return closestIdx;
    }
  }
  return closestIdx;
}

/** 移动图层（越界索引会被夹到合法范围，位置不变时返回原数组的拷贝）。 */
export function moveLayer(
  layers: StyleLayer[],
  move: { oldIndex: number; newIndex: number },
): StyleLayer[] {
  const next = layers.slice();
  if (next.length === 0) return next;
  const oldIndex = Math.min(Math.max(move.oldIndex, 0), next.length - 1);
  const newIndex = Math.min(Math.max(move.newIndex, 0), next.length - 1);
  if (oldIndex === newIndex) return next;
  const [moved] = next.splice(oldIndex, 1);
  next.splice(newIndex, 0, moved);
  return next;
}

export function removeLayer(layers: StyleLayer[], index: number): StyleLayer[] {
  const next = layers.slice();
  if (index < 0 || index >= next.length) return next;
  next.splice(index, 1);
  return next;
}

/** 复制图层：深拷贝后 id 追加 `-copy`，并插入到原图层之前。 */
export function duplicateLayer(layers: StyleLayer[], index: number): StyleLayer[] {
  const next = layers.slice();
  if (index < 0 || index >= next.length) return next;
  const sourceLayer = next[index];
  if (!isLayerObject(sourceLayer)) return next;
  const cloned = cloneJson(sourceLayer) as StyleLayer;
  // 副本 id 默认追加 `-copy`；若已存在（例如重复复制同一原始图层）则继续生成 `-copy-2`、`-copy-3`…，
  // 避免产生重复图层 id 导致样式校验失败；缺失/非字符串 id 的畸形图层使用安全默认前缀修复。
  const originalId = (cloned as any).id;
  const baseId = typeof originalId === "string" && originalId.length > 0
    ? `${originalId}-copy`
    : "new-layer";
  cloned.id = nextLayerId(next, baseId);
  next.splice(index, 0, cloned);
  return next;
}

export function toggleLayerVisibility(layer: StyleLayer): StyleLayer {
  if (!isLayerObject(layer)) return layer;
  const changedLayout: Record<string, any> = copyPropertyGroup((layer as any).layout);
  changedLayout.visibility = changedLayout.visibility === "none" ? "visible" : "none";
  return { ...layer, layout: changedLayout } as StyleLayer;
}

export function renameLayer(layer: StyleLayer, newId: string): StyleLayer {
  if (!isLayerObject(layer)) return { id: newId } as StyleLayer;
  return { ...layer, id: newId };
}

/** 按图层类型筛选可用的 source（与 React 版 ModalAdd.getSources 一致）。 */
export function getSourcesForLayerType(
  sources: Record<string, SourceWithLayers>,
  type: string,
): string[] {
  switch (type) {
    case "background":
      return [];
    case "hillshade":
    case "color-relief":
      return Object.entries(sources).filter(([, v]) => isPlainObject(v) && v.type === "raster-dem").map(([k]) => k);
    case "raster":
      return Object.entries(sources).filter(([, v]) => isPlainObject(v) && v.type === "raster").map(([k]) => k);
    case "heatmap":
    case "circle":
    case "fill":
    case "fill-extrusion":
    case "line":
    case "symbol":
      return Object.entries(sources)
        .filter(([, v]) => isPlainObject(v) && (v.type === "vector" || v.type === "geojson"))
        .map(([k]) => k);
    default:
      return [];
  }
}

/** 生成唯一图层 id：`new-layer` / `new-layer-2` / ... */
export function nextLayerId(layers: StyleLayer[], base = "new-layer"): string {
  const ids = new Set(layers.map(layer => layerIdOf(layer)));
  if (!ids.has(base)) return base;
  let n = 2;
  while (ids.has(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}

/**
 * 按类型创建新图层（对应 React 版“添加图层”弹窗创建出的最小图层对象）。
 */
export function createLayer(options: {
  id: string;
  type: string;
  source?: string;
  sourceLayer?: string;
}): StyleLayer {
  const layer: Record<string, any> = {
    id: options.id,
    type: options.type,
  };
  if (options.type !== "background") {
    if (options.source !== undefined) layer.source = options.source;
    if (!NON_SOURCE_LAYERS.includes(options.type) && options.sourceLayer) {
      layer["source-layer"] = options.sourceLayer;
    }
  }
  return layer as StyleLayer;
}