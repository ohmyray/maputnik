// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { Context } from "cordis";
import { SpecService, StyleService } from "@maputnik/cordis";
import { ensureStyleValidity } from "@maputnik/core";
import type { StyleSpecificationWithId } from "@maputnik/core";
import {
  INSPECT_BACKGROUND_LAYER_ID,
  MapService,
  PREVIEW_BACKGROUND_LAYER_ID,
  buildInspectStyle,
  buildPreviewStyle,
  featureColor,
  groupInspectFeatures,
  normalizeInspectLayerId,
  parseNominatimResults,
} from "./index";

function makeStyle(): StyleSpecificationWithId {
  return ensureStyleValidity({
    version: 8,
    id: "inspect-test",
    center: [113.3, 23.127],
    zoom: 12,
    sources: {
      places: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
      raster: { type: "raster", tiles: ["https://x/{z}/{x}/{y}.png"] },
    },
    layers: [
      { id: "bg", type: "background", paint: { "background-color": "#fff" } },
      { id: "water", type: "fill", source: "places", "source-layer": "water", paint: { "fill-color": "#00f" }, filter: ["==", "class", "water"] },
      { id: "roads", type: "line", source: "places", "source-layer": "road", paint: { "line-color": "#000" } },
      { id: "pois", type: "symbol", source: "places", "source-layer": "poi", layout: { "icon-image": "airport" } },
      { id: "sat", type: "raster", source: "raster" },
    ],
  } as any);
}

class FakeMap {
  listeners = new Map<string, Array<(event: any) => void>>();
  styleCalls: any[] = [];
  controls: Array<[string, any, any]> = [];
  cameraCalls: Array<[string, any]> = [];
  showTileBoundaries = false;
  showCollisionBoxes = false;
  showOverdrawInspector = false;
  maxZoom = 22;
  features: any[] = [];
  constructor(public options: any) {}
  on(type: string, fn: (event: any) => void) { const list = this.listeners.get(type) ?? []; list.push(fn); this.listeners.set(type, list); return this; }
  emit(type: string, event: any = {}) { for (const fn of this.listeners.get(type) ?? []) fn(event); }
  remove() {}
  setStyle(style: any) { this.styleCalls.push(style); }
  getCenter() { return { lng: 113.3, lat: 23.127 }; }
  getZoom() { return 12; }
  getBearing() { return 0; }
  getPitch() { return 0; }
  getBounds() { return { toArray: () => [[113, 23], [113.5, 23.5]] }; }
  flyTo(o: any) { this.cameraCalls.push(["flyTo", o]); }
  fitBounds(b: any, o: any) { this.cameraCalls.push(["fitBounds", [b, o]]); }
  addControl(c: any, p: any) { this.controls.push(["add", c, p]); }
  removeControl(c: any) { this.controls.push(["remove", c, undefined]); }
  setMaxZoom(z: number) { this.maxZoom = z; }
  queryRenderedFeatures() { return this.features; }
  project() { return { x: 1, y: 2 }; }
  unproject() { return { lng: 113.3, lat: 23.127 }; }
}

function makeCtx(config: any = {}) {
  const maps: FakeMap[] = [];
  const ctx = new Context();
  ctx.plugin(SpecService);
  ctx.plugin(StyleService, { initialStyle: makeStyle() });
  ctx.plugin(MapService, {
    ...config,
    createMap: (options: any) => {
      const map = new FakeMap(options);
      maps.push(map);
      return map;
    },
  });
  return { ctx, maps };
}

const container = () => document.createElement("div");

describe("buildInspectStyle / 要素分组", () => {
  it("构造检查器样式：深色背景、过滤栅格源与图层、按几何类型重新着色", () => {
    const style = buildInspectStyle(makeStyle());
    expect(style.sources).toHaveProperty("places");
    expect(style.sources).not.toHaveProperty("raster");
    expect(style.layers[0]).toMatchObject({ id: INSPECT_BACKGROUND_LAYER_ID, type: "background", paint: { "background-color": "#1c1f24" } });
    expect(style.layers.map(l => l.id)).toEqual([INSPECT_BACKGROUND_LAYER_ID, "water", "roads", "pois"]);
    expect(style.layers[1]).toMatchObject({
      id: "water",
      type: "fill",
      source: "places",
      "source-layer": "water",
      filter: ["==", "class", "water"],
    });
    expect((style.layers[1] as any).paint["fill-color"]).toBe(featureColor("water"));
    expect(style.layers[2].type).toBe("line");
    expect(style.layers[3].type).toBe("circle");
  });

  it("检查器样式跳过 null 与缺 id/type 的畸形图层，不崩溃", () => {
    const style: any = {
      version: 8,
      sources: {
        places: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
      },
      layers: [
        null,
        { type: "background" },
        { id: 42, type: "fill", source: "places" },
        { id: "water", type: "fill", source: "places", paint: { "fill-color": "#00f" } },
      ],
    };
    const inspect = buildInspectStyle(style);
    expect(inspect.layers.map(layer => layer.id)).toEqual([INSPECT_BACKGROUND_LAYER_ID, "water"]);
    const withMissingHighlight = buildInspectStyle(style, { type: "fill", source: "places" } as any);
    expect(withMissingHighlight.layers.map(layer => layer.id)).toEqual([INSPECT_BACKGROUND_LAYER_ID, "water"]);
  });

  it("检查器样式跳过畸形 sources 与引用无效 source 的图层及高亮层", () => {
    const style: any = {
      version: 8,
      sources: {
        good: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
        bad: 123,
        empty: null,
        list: [],
      },
      layers: [
        { id: "bg", type: "background" },
        { id: "good", type: "fill", source: "good" },
        { id: "bad", type: "fill", source: "bad" },
        { id: "missing", type: "fill", source: "none" },
      ],
    };
    const inspect = buildInspectStyle(style, { id: "bad", type: "fill", source: "bad" } as any);
    expect(Object.keys(inspect.sources)).toEqual(["good"]);
    expect(inspect.layers.map(layer => layer.id)).toEqual([INSPECT_BACKGROUND_LAYER_ID, "good"]);

    for (const sources of [null, [], "bad-root"]) {
      const rootStyle: any = {
        version: 8,
        sources,
        layers: [{ id: "bg", type: "background" }, { id: "f", type: "fill", source: "x" }],
      };
      const rootInspect = buildInspectStyle(rootStyle);
      expect(rootInspect.sources).toEqual({});
      expect(rootInspect.layers.map(layer => layer.id)).toEqual([INSPECT_BACKGROUND_LAYER_ID]);
    }
  });

  it("选中图层生成高亮层，normalizeInspectLayerId 还原原图层 id", () => {
    const style = buildInspectStyle(makeStyle(), makeStyle().layers[1]);
    const highlight = style.layers.at(-1) as any;
    expect(highlight.id).toBe("water__highlight");
    expect(highlight.type).toBe("fill");
    expect(highlight.paint["fill-color"]).toBe("#ffd400");
    expect(normalizeInspectLayerId("water__highlight")).toBe("water");
    expect(normalizeInspectLayerId("water")).toBe("water");
    expect(buildInspectStyle(makeStyle(), makeStyle().layers[0]).layers).toHaveLength(4);
  });

  it("源 ID 为 __proto__ 时检查器样式保留自有源且不污染原型", () => {
    const style: any = {
      version: 8,
      sources: {
        places: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
      },
      layers: [{ id: "water", type: "fill", source: "places", paint: { "fill-color": "#00f" } }],
    };
    Object.defineProperty(style.sources, "__proto__", {
      value: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
      enumerable: true,
      writable: true,
      configurable: true,
    });
    const inspect = buildInspectStyle(style);
    expect(Object.prototype.hasOwnProperty.call(inspect.sources, "__proto__")).toBe(true);
    expect((inspect.sources as any)["__proto__"].type).toBe("geojson");
    expect((Object.getPrototypeOf(inspect.sources)).type).toBeUndefined();
  });

  it("groupInspectFeatures 分组、去重并计数", () => {
    const groups = groupInspectFeatures([
      { layerId: "water__highlight", sourceLayer: "water", properties: { class: "lake", name: "湖" } },
      { layerId: "water", sourceLayer: "water", properties: { class: "lake", name: "湖" } },
      { layerId: "water", sourceLayer: "water", properties: { class: "river" } },
      { layerId: "roads", sourceLayer: "road", properties: { kind: "main" } },
    ]);
    expect(groups).toHaveLength(2);
    expect(groups[0].sourceLayer).toBe("water");
    expect(groups[0].features).toHaveLength(2);
    expect(groups[0].features[0].layerId).toBe("water");
    expect(groups[0].features[0].count).toBe(2);
    expect(groups[1].features[0].layerId).toBe("roads");
  });
});

describe("MapService 检查器、调试选项、导航与搜索", () => {
  it("setInspectMode 切换样式并高亮选中图层，退出后恢复预览样式", async () => {
    const { ctx, maps } = makeCtx();
    const modeEvents: any[] = [];
    ctx.on("map/mode", event => modeEvents.push(event));
    await ctx.map.attach(container());
    const map = maps[0];
    expect(map.styleCalls).toHaveLength(0);
    ctx.style.selectLayer(2);

    ctx.map.setInspectMode(true);
    expect(ctx.map.mapMode).toBe("inspect");
    expect(modeEvents).toEqual([{ mode: "inspect", inspect: true }]);
    const inspectStyle = map.styleCalls.at(-1);
    expect(inspectStyle.layers[0].id).toBe(INSPECT_BACKGROUND_LAYER_ID);
    expect(inspectStyle.layers.at(-1).id).toBe("roads__highlight");

    // 选中变化刷新高亮层
    ctx.style.selectLayer(1);
    expect((map.styleCalls.at(-1) as any).layers.at(-1).id).toBe("water__highlight");

    // 样式变化沿用检查器模式
    ctx.style.changeLayerProperty(1, "paint", "fill-color", "#123456");
    expect((map.styleCalls.at(-1) as any).layers[0].id).toBe(INSPECT_BACKGROUND_LAYER_ID);

    ctx.map.setInspectMode(false);
    expect(ctx.map.inspectModeEnabled).toBe(false);
    const preview = map.styleCalls.at(-1);
    expect(preview.layers[0].id).toBe("bg");
    expect(modeEvents.at(-1)).toEqual({ mode: "map", inspect: false });
  });

  it("未挂载时设置 inspect 模式，挂载后直接使用 inspect 样式", async () => {
    const { ctx, maps } = makeCtx();
    ctx.map.setInspectMode(true);
    await ctx.map.attach(container());
    expect(maps[0].options.style.layers[0].id).toBe(INSPECT_BACKGROUND_LAYER_ID);
  });

  it("调试选项应用到地图实例并在挂载后重放", async () => {
    const { ctx, maps } = makeCtx({ debugOptions: { showTileBoundaries: true, maxZoom: 18 } });
    const debugEvents = vi.fn();
    ctx.on("map/debug", debugEvents);
    await ctx.map.attach(container());
    const map = maps[0];
    expect(map.showTileBoundaries).toBe(true);
    expect(map.maxZoom).toBe(18);

    ctx.map.setDebugOptions({ showCollisionBoxes: true, showOverdrawInspector: true, maxZoom: 15 });
    expect(ctx.map.debug).toEqual({ showTileBoundaries: true, showCollisionBoxes: true, showOverdrawInspector: true, maxZoom: 15 });
    expect(map.showCollisionBoxes).toBe(true);
    expect(map.showOverdrawInspector).toBe(true);
    expect(map.maxZoom).toBe(15);
    expect(debugEvents).toHaveBeenCalledTimes(1);

    ctx.map.setDebugOptions({ maxZoom: undefined, showTileBoundaries: false });
    expect(ctx.map.debug.maxZoom).toBeUndefined();
    expect(map.showTileBoundaries).toBe(false);
    expect(map.maxZoom).toBe(22);
  });

  it("addNavigationControl / removeNavigationControl 委托给地图控件", async () => {
    const { ctx, maps } = makeCtx();
    expect(() => ctx.map.addNavigationControl()).not.toThrow();
    await ctx.map.attach(container());
    const map = maps[0];
    ctx.map.addNavigationControl("top-right", { showZoom: true });
    expect(map.controls).toHaveLength(2);
    expect(map.controls[0][0]).toBe("add");
    expect(map.controls[0][2]).toBe("top-right");
    expect(map.controls[1][0]).toBe("add");
    expect(map.controls[1][2]).toBe("top-right");
    ctx.map.removeNavigationControl();
    expect(map.controls).toHaveLength(4);
    expect(map.controls[2][0]).toBe("remove");
    expect(map.controls[3][0]).toBe("remove");
  });

  it("search 使用 searchProvider，flyToSearchResult 优先 fitBounds；空查询返回 []", async () => {
    const provider = vi.fn(async () => [{
      id: "1",
      placeName: "越秀公园",
      center: [113.26, 23.14] as [number, number],
      bbox: [113.25, 23.13, 113.27, 23.15] as [number, number, number, number],
    }]);
    const { ctx, maps } = makeCtx({ searchProvider: provider });
    expect(await ctx.map.search("   ")).toEqual([]);
    expect(provider).not.toHaveBeenCalled();
    const results = await ctx.map.search("越秀公园");
    expect(results[0].placeName).toBe("越秀公园");
    expect(provider).toHaveBeenCalledWith("越秀公园");

    await ctx.map.attach(container());
    const map = maps[0];
    ctx.map.flyToSearchResult(results[0]);
    expect(map.cameraCalls[0]).toEqual(["fitBounds", [[[113.25, 23.13], [113.27, 23.15]], { padding: 40, maxZoom: 14 }]]);
    ctx.map.flyToSearchResult({ id: "2", placeName: "点", center: [114, 24] });
    expect(map.cameraCalls[1]).toEqual(["flyTo", { center: [114, 24], zoom: 14 }]);
  });

  it("默认搜索解析 Nominatim 响应，失败时返回 []", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        features: [
          { id: 7, bbox: [1, 2, 3, 4], properties: { display_name: "北京" }, geometry: { type: "Polygon", coordinates: [] } },
          { geometry: { type: "Point", coordinates: [113.3, 23.1] }, properties: { display_name: "点" } },
          { properties: {} },
        ],
      }),
    }));
    vi.stubGlobal("fetch", fetchMock);
    const { ctx } = makeCtx();
    const results = await ctx.map.search("北京");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(results).toEqual([
      { id: "7", placeName: "北京", center: [2, 3], bbox: [1, 2, 3, 4], properties: { display_name: "北京" }, geometry: { type: "Polygon", coordinates: [] } },
      { id: "1", placeName: "点", center: [113.3, 23.1], bbox: undefined, properties: { display_name: "点" }, geometry: { type: "Point", coordinates: [113.3, 23.1] } },
    ]);

    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    expect(await ctx.map.search("x")).toEqual([]);
    expect(parseNominatimResults(null, "x")).toEqual([]);
    vi.unstubAllGlobals();
  });

  it("inspect 模式下查询/事件把 __highlight 图层 id 还原并带上 layerType", async () => {
    const { ctx, maps } = makeCtx();
    await ctx.map.attach(container());
    const map = maps[0];
    map.features = [{
      id: 1,
      source: "places",
      sourceLayer: "water",
      layer: { id: "water__highlight", type: "fill", source: "places", "source-layer": "water" },
      properties: { class: "lake" },
      geometry: { type: "Polygon", coordinates: [] },
    }];
    const click = vi.fn();
    ctx.on("map/click", click);
    map.emit("click", { point: { x: 1, y: 2 }, lngLat: { lng: 113.3, lat: 23.1 } });
    expect(click.mock.calls[0][0].features[0]).toMatchObject({
      layerId: "water",
      layerType: "fill",
      source: "places",
      sourceLayer: "water",
    });
  });
});

describe("buildPreviewStyle 畸形 sources 容错", () => {
  it("剔除畸形 source 条目及引用它们的图层，不修改原样式", () => {
    const style: any = {
      version: 8,
      id: "preview-test",
      sources: {
        good: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
        bad: 123,
        empty: null,
        list: [],
      },
      layers: [
        { id: "bg", type: "background" },
        { id: "good-fill", type: "fill", source: "good" },
        { id: "bad-fill", type: "fill", source: "bad" },
        { id: "missing-fill", type: "fill", source: "missing" },
        { id: "broken", type: 123, source: "good" },
        null,
      ],
    };
    const preview = buildPreviewStyle(style);
    expect(Object.keys(preview.sources)).toEqual(["good"]);
    expect(preview.layers.map(layer => layer.id)).toEqual(["bg", "good-fill"]);
    expect(style.sources.bad).toBe(123);
    expect(style.layers).toHaveLength(6);
  });

  it("sources 根字段为 null/数组/字符串时回退为空对象，并在无可用图层时补背景层", () => {
    for (const sources of [null, [], "bad-root"]) {
      const style: any = {
        version: 8,
        id: "preview-root",
        sources,
        layers: [
          { id: "bg", type: "background" },
          { id: "fill", type: "fill", source: "x" },
        ],
      };
      const preview = buildPreviewStyle(style);
      expect(preview.sources).toEqual({});
      expect(preview.layers.map(layer => layer.id)).toEqual(["bg"]);

      const onlyInvalid = buildPreviewStyle({
        ...style,
        layers: [{ id: "fill", type: "fill", source: "x" }],
      } as any);
      expect(onlyInvalid.sources).toEqual({});
      expect(onlyInvalid.layers.map(layer => layer.id)).toEqual([PREVIEW_BACKGROUND_LAYER_ID]);
    }
  });


  it("buildPreviewStyle / buildInspectStyle 将异常 version 归一为 8 并清理无效相机字段", () => {
    for (const version of [undefined, null, "8", 9, { bad: 1 }]) {
      const raw: any = {
        id: "preview-bad-version",
        center: ["bad", "bad"],
        zoom: "bad",
        bearing: Number.NaN,
        pitch: "bad",
        sources: { good: { type: "geojson", data: { type: "FeatureCollection", features: [] } } },
        layers: [{ id: "bg", type: "background" }],
      };
      if (version !== undefined) raw.version = version;
      const preview = buildPreviewStyle(raw);
      expect(preview.version).toBe(8);
      for (const key of ["center", "zoom", "bearing", "pitch"]) {
        expect(preview).not.toHaveProperty(key);
      }
      expect(preview.layers.map(layer => layer.id)).toEqual(["bg"]);
      // 原样式保持不变
      if (version !== undefined) expect(raw.version).toEqual(version);
      expect(raw.center).toEqual(["bad", "bad"]);

      const inspect = buildInspectStyle(raw);
      expect(inspect.version).toBe(8);
    }
  });

  it("根级 layers 为 null/对象/字符串时预览补背景层，检查器样式不抛错", () => {
    for (const layers of [null, { id: "bg" }, "bad", 123, undefined]) {
      const raw: any = {
        version: 8,
        id: "preview-bad-layers",
        sources: { good: { type: "geojson", data: { type: "FeatureCollection", features: [] } } },
      };
      if (layers !== undefined) raw.layers = layers;
      const style = ensureStyleValidity(raw);
      const preview = buildPreviewStyle(style);
      expect(preview.layers.map(layer => layer.id)).toEqual([PREVIEW_BACKGROUND_LAYER_ID]);
      expect(Object.keys(preview.sources)).toEqual(["good"]);

      const inspect = buildInspectStyle(style);
      expect(inspect.layers.map(layer => layer.id)).toEqual([INSPECT_BACKGROUND_LAYER_ID]);
      expect(Object.keys(inspect.sources)).toEqual(["good"]);
      if (layers !== undefined) expect((style as any).layers).toEqual(layers);
    }
  });
});
