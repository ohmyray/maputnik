import { describe, expect, it } from "vitest";
import {
  changeProperty,
  changeType,
  createLayer,
  duplicateLayer,
  findClosestCommonPrefix,
  getSourcesForLayerType,
  layerPrefix,
  moveLayer,
  NON_SOURCE_LAYERS,
  nextLayerId,
  removeLayer,
  renameLayer,
  toggleLayerVisibility,
} from "./layer";
import type { SourceWithLayers, StyleLayer } from "./types";
import { formatLayerId } from "./helpers";

const fillLayer = (overrides: Record<string, any> = {}): StyleLayer => ({
  id: "water-fill",
  type: "fill",
  source: "openmaptiles",
  "source-layer": "water",
  paint: { "fill-color": "#0000ff", "fill-opacity": 0.5 },
  layout: { visibility: "visible" },
  ...overrides,
} as StyleLayer);

describe("layer 纯逻辑", () => {
  it("changeProperty 写入 paint / layout 属性", () => {
    const layer = fillLayer();
    const next = changeProperty(layer, "paint", "fill-color", "#ff0000");
    expect((next as any).paint["fill-color"]).toBe("#ff0000");
    expect((layer as any).paint["fill-color"]).toBe("#0000ff");
  });

  it("changeProperty 删除属性，分组删空后移除分组", () => {
    const layer = fillLayer({ paint: { "fill-color": "#fff" } });
    const next = changeProperty(layer, "paint", "fill-color", undefined);
    expect(next).not.toHaveProperty("paint");
  });

  it("畸形 paint/layout/metadata 在写入、删除与显隐切换时重建为干净对象", () => {
    for (const malformed of ["bad", ["bad"], 123, true, null, {}]) {
      const layer = fillLayer({ paint: malformed, layout: malformed, metadata: malformed });
      const painted = changeProperty(layer, "paint", "fill-opacity", 0.5);
      expect((painted as any).paint).toEqual({ "fill-opacity": 0.5 });
      const laidOut = changeProperty(layer, "layout", "visibility", "none");
      expect((laidOut as any).layout).toEqual({ visibility: "none" });
      const commented = changeProperty(layer, "metadata", "maputnik:comment", "修复备注");
      expect((commented as any).metadata).toEqual({ "maputnik:comment": "修复备注" });
      expect(changeProperty(layer, "paint", "fill-opacity", undefined)).not.toHaveProperty("paint");
      expect((toggleLayerVisibility(layer) as any).layout).toEqual({ visibility: "none" });
      expect((toggleLayerVisibility(toggleLayerVisibility(layer)) as any).layout).toEqual({ visibility: "visible" });
      const changedType = changeType(layer, "line");
      expect((changedType as any).paint).toEqual({});
      expect((changedType as any).layout).toEqual({});
    }
  });

  it("changeProperty 在 group 为 null 时修改顶层字段", () => {
    const layer = fillLayer();
    const next = changeProperty(layer, null, "minzoom", 3);
    expect(next.minzoom).toBe(3);
    const removed = changeProperty(next, null, "minzoom", undefined);
    expect(removed).not.toHaveProperty("minzoom");
  });

  it("changeType 清理新类型不支持的 paint / layout 属性", () => {
    const layer = fillLayer({ layout: { visibility: "visible", "fill-sort-key": 1 } });
    const next = changeType(layer, "line");
    expect(next.type).toBe("line");
    expect((next as any).paint).not.toHaveProperty("fill-color");
    expect((next as any).layout).not.toHaveProperty("fill-sort-key");
    expect((next as any).layout.visibility).toBe("visible");
  });

  it("changeType 切到 background 时移除 source / source-layer / filter", () => {
    const layer = fillLayer({ filter: ["==", "class", "water"] });
    const next = changeType(layer, "background");
    expect(next).not.toHaveProperty("source");
    expect(next).not.toHaveProperty("source-layer");
    expect(next).not.toHaveProperty("filter");
  });

  it("moveLayer 支持越界夹取且不修改原数组", () => {
    const layers = [fillLayer({ id: "a" }), fillLayer({ id: "b" }), fillLayer({ id: "c" })];
    expect(moveLayer(layers, { oldIndex: 0, newIndex: 2 }).map(l => l.id)).toEqual(["b", "c", "a"]);
    expect(moveLayer(layers, { oldIndex: 0, newIndex: 99 }).map(l => l.id)).toEqual(["b", "c", "a"]);
    expect(moveLayer(layers, { oldIndex: 2, newIndex: 99 }).map(l => l.id)).toEqual(["a", "b", "c"]);
    expect(layers.map(l => l.id)).toEqual(["a", "b", "c"]);
  });

  it("removeLayer / renameLayer / toggleLayerVisibility", () => {
    const layers = [fillLayer({ id: "a" }), fillLayer({ id: "b" })];
    expect(removeLayer(layers, 0).map(l => l.id)).toEqual(["b"]);
    expect(removeLayer(layers, 99)).toHaveLength(2);
    expect(renameLayer(layers[0], "x").id).toBe("x");

    const hidden = toggleLayerVisibility(layers[0]);
    expect((hidden as any).layout.visibility).toBe("none");
    expect((toggleLayerVisibility(hidden) as any).layout.visibility).toBe("visible");
  });

  it("duplicateLayer 深拷贝并在原图层之前插入 -copy", () => {
    const layers = [fillLayer({ id: "a" }), fillLayer({ id: "b" })];
    const next = duplicateLayer(layers, 0);
    expect(next.map(l => l.id)).toEqual(["a-copy", "a", "b"]);
    expect(next[0]).not.toBe(layers[0]);
    expect((next[0] as any).paint).not.toBe((layers[0] as any).paint);
  });

  it("duplicateLayer 在 -copy 已存在时生成不冲突的副本 id", () => {
    const layers = [fillLayer({ id: "a-copy" }), fillLayer({ id: "a" }), fillLayer({ id: "a-copy-2" })];
    const next = duplicateLayer(layers, 1);
    expect(next.map(l => l.id)).toEqual(["a-copy", "a-copy-3", "a", "a-copy-2"]);
    expect(next[1]).toMatchObject({ type: "fill", source: "openmaptiles", "source-layer": "water" });
  });

  it("畸形图层条目不会导致复制/显隐/重命名/前缀计算崩溃", () => {
    const malformed = [null, { type: "background" }, { id: "good", type: "background" }] as any as StyleLayer[];
    expect(duplicateLayer(malformed, 0)).toHaveLength(3);
    expect((duplicateLayer(malformed, 0) as any)[0]).toBeNull();
    expect(toggleLayerVisibility(null as any)).toBeNull();
    expect(renameLayer(null as any, "fixed")).toEqual({ id: "fixed" });
    expect(layerPrefix(undefined)).toBe("");
    expect(findClosestCommonPrefix(malformed, 2)).toBe(2);
    expect(nextLayerId(malformed)).toBe("new-layer");
    const copied = duplicateLayer([{ type: "background" } as any], 0);
    expect(copied.map(layer => (layer as any).id)).toEqual(["new-layer", undefined]);
  });

  it("formatLayerId 安全格式化非字符串与缺失 id", () => {
    expect(formatLayerId("water")).toBe("'water'");
    expect(formatLayerId("")).toBe("[empty_string]");
    expect(formatLayerId(42)).toBe("'42'");
    expect(formatLayerId(undefined)).toBe("");
    expect(formatLayerId(null)).toBe("");
  });

  it("layerPrefix / findClosestCommonPrefix", () => {
    const layers = [fillLayer({ id: "road_main" }), fillLayer({ id: "road-second" }), fillLayer({ id: "water" })];
    expect(layerPrefix("road_main")).toBe("road");
    // water 与上一个图层 road-second 前缀不同，返回自身索引 2
    expect(findClosestCommonPrefix(layers, 2)).toBe(2);
    // road-second 与 road_main 同前缀，返回 0
    expect(findClosestCommonPrefix(layers, 1)).toBe(0);
  });

  it("nextLayerId 生成不冲突的 id", () => {
    expect(nextLayerId([])).toBe("new-layer");
    expect(nextLayerId([fillLayer({ id: "new-layer" })])).toBe("new-layer-2");
  });

  it("createLayer 按类型带上 source / source-layer", () => {
    expect(createLayer({ id: "bg", type: "background", source: "x" })).toEqual({ id: "bg", type: "background" });
    expect(createLayer({ id: "f", type: "fill", source: "s", sourceLayer: "water" })).toEqual({
      id: "f",
      type: "fill",
      source: "s",
      "source-layer": "water",
    });
    // heatmap 使用 vector 源时必须保留 source-layer；使用 GeoJSON 源未选 source-layer 时省略
    expect(createLayer({ id: "h", type: "heatmap", source: "vec", sourceLayer: "water" })).toEqual({
      id: "h",
      type: "heatmap",
      source: "vec",
      "source-layer": "water",
    });
    expect(createLayer({ id: "h-geo", type: "heatmap", source: "geo" })).toEqual({
      id: "h-geo",
      type: "heatmap",
      source: "geo",
    });
    expect(NON_SOURCE_LAYERS).not.toContain("heatmap");
  });

  it("getSourcesForLayerType 按源类型过滤", () => {
    const sources: Record<string, SourceWithLayers> = {
      vec: { type: "vector", url: "x", layers: [] },
      geo: { type: "geojson", data: {}, layers: [] },
      ras: { type: "raster", tiles: [], layers: [] },
      dem: { type: "raster-dem", tiles: [], layers: [] },
    };
    expect(getSourcesForLayerType(sources, "fill")).toEqual(["vec", "geo"]);
    expect(getSourcesForLayerType(sources, "raster")).toEqual(["ras"]);
    expect(getSourcesForLayerType(sources, "hillshade")).toEqual(["dem"]);
    expect(getSourcesForLayerType(sources, "background")).toEqual([]);
  });

  it("getSourcesForLayerType 跳过 null、原始值与数组等畸形 source 条目", () => {
    const sources: any = {
      vec: { type: "vector", url: "x", layers: [] },
      nullEntry: null,
      numberEntry: 123,
      arrayEntry: [],
      bogus: { type: "bogus" },
    };
    expect(getSourcesForLayerType(sources, "fill")).toEqual(["vec"]);
    expect(getSourcesForLayerType(sources, "raster")).toEqual([]);
    expect(getSourcesForLayerType(sources, "hillshade")).toEqual([]);
  });
});