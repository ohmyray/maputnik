import { describe, expect, it, vi } from "vitest";
import { Context } from "cordis";
import type { MapOptions, MapGeoJSONFeature } from "maplibre-gl";
import { SpecService, StyleService } from "@maputnik/cordis";
import type { StyleSpecificationWithId } from "@maputnik/core";
import { createEmptyStyle, ensureStyleValidity } from "@maputnik/core";
import { INSPECT_BACKGROUND_LAYER_ID, MapService, PREVIEW_BACKGROUND_LAYER_ID, layerWatcherPlugin } from "./index";
import type { MapServiceConfig, MapViewState } from "./index";

function makeStyle(layers: any[] = [], extra: Record<string, any> = {}): StyleSpecificationWithId {
  return ensureStyleValidity({
    version: 8,
    id: "map-test-style",
    sources: {},
    layers,
    center: [113.3, 23.127],
    zoom: 12,
    ...extra,
  } as any);
}

const demoStyle = () => makeStyle([
  { id: "bg", type: "background", paint: { "background-color": "#f0f0f0" } },
  { id: "water", type: "fill", source: "places", "source-layer": "water", paint: { "fill-color": "#00f" } },
], {
  sources: {
    places: {
      type: "geojson",
      data: { type: "FeatureCollection", features: [] },
    },
  },
});

class FakeMap {
  readonly options: MapOptions;
  readonly listeners = new Map<string, Array<(event: any) => void>>();
  readonly styleCalls: any[] = [];
  readonly styleOptionsCalls: any[] = [];
  readonly cameraCalls: Array<[string, any]> = [];
  readonly controls: Array<[string, any, any]> = [];
  readonly queryCalls: Array<[any, any]> = [];
  readonly sourceQueryCalls: Array<[string, any]> = [];
  style: any = { tileManagers: {} };
  sourceFeatures = new Map<string, any[]>();
  removed = 0;
  styleError: Error | null = null;
  queryError: Error | null = null;
  features: MapGeoJSONFeature[] = [];
  zoom: number;
  center: { lng: number; lat: number };
  bearing = 0;
  pitch = 0;
  bounds: [[number, number], [number, number]] = [[113.2, 23.1], [113.4, 23.2]];
  projectResult = { x: 111, y: 222 };
  unprojectResult = { lng: 113.5, lat: 23.2 };

  constructor(options: MapOptions) {
    this.options = options;
    this.zoom = typeof options.zoom === "number" ? options.zoom : 12;
    const center = options.center as any;
    this.center = Array.isArray(center)
      ? { lng: center[0], lat: center[1] }
      : { lng: 0, lat: 0 };
  }

  on(type: string, listener: (event: any) => void): this {
    const list = this.listeners.get(type) ?? [];
    list.push(listener);
    this.listeners.set(type, list);
    return this;
  }

  emit(type: string, event: any = {}): void {
    for (const listener of this.listeners.get(type) ?? []) listener(event);
  }

  remove(): void {
    this.removed++;
  }

  setStyle(style: any, options?: any): void {
    if (this.styleError) throw this.styleError;
    this.styleCalls.push(style);
    this.styleOptionsCalls.push(options);
  }

  getCenter() {
    return { ...this.center };
  }

  getZoom() {
    return this.zoom;
  }

  getBearing() {
    return this.bearing;
  }

  getPitch() {
    return this.pitch;
  }

  getBounds() {
    return { toArray: () => this.bounds };
  }

  flyTo(options: any) {
    this.cameraCalls.push(["flyTo", options]);
  }

  easeTo(options: any) {
    this.cameraCalls.push(["easeTo", options]);
  }

  jumpTo(options: any) {
    this.cameraCalls.push(["jumpTo", options]);
  }

  fitBounds(bounds: any, options?: any) {
    this.cameraCalls.push(["fitBounds", [bounds, options]]);
  }

  zoomIn(options?: any) {
    this.cameraCalls.push(["zoomIn", options]);
  }

  zoomOut(options?: any) {
    this.cameraCalls.push(["zoomOut", options]);
  }

  setZoom(zoom: number) {
    this.cameraCalls.push(["setZoom", zoom]);
  }

  setCenter(center: any) {
    this.cameraCalls.push(["setCenter", center]);
  }

  setBearing(bearing: number) {
    this.cameraCalls.push(["setBearing", bearing]);
  }

  setPitch(pitch: number) {
    this.cameraCalls.push(["setPitch", pitch]);
  }

  resetNorth(options?: any) {
    this.cameraCalls.push(["resetNorth", options]);
  }

  stop() {
    this.cameraCalls.push(["stop", undefined]);
  }

  resize() {
    this.cameraCalls.push(["resize", undefined]);
  }

  addControl(control: any, position?: any) {
    this.controls.push(["add", control, position]);
  }

  removeControl(control: any) {
    this.controls.push(["remove", control, undefined]);
  }

  queryRenderedFeatures(geometryOrOptions?: any, options?: any) {
    this.queryCalls.push([geometryOrOptions, options]);
    if (this.queryError) throw this.queryError;
    return this.features;
  }

  querySourceFeatures(sourceId: string, params?: any) {
    this.sourceQueryCalls.push([sourceId, params]);
    if (this.queryError) throw this.queryError;
    const key = `${sourceId}:${params?.sourceLayer ?? ""}`;
    return this.sourceFeatures.get(key) ?? this.sourceFeatures.get(sourceId) ?? [];
  }

  project(_lngLat: any) {
    return { ...this.projectResult };
  }

  unproject(_point: any) {
    return { ...this.unprojectResult };
  }
}

interface CtxOptions {
  initialStyle?: StyleSpecificationWithId;
  config?: Omit<MapServiceConfig, "createMap">;
  createMap?: (options: MapOptions) => any;
}

function makeCtx(options: CtxOptions = {}) {
  const ctx = new Context();
  ctx.plugin(SpecService);
  ctx.plugin(StyleService, { initialStyle: options.initialStyle ?? demoStyle() });
  const maps: FakeMap[] = [];
  const receivedOptions: MapOptions[] = [];
  ctx.plugin(MapService, {
    ...options.config,
    createMap: (mapOptions: MapOptions) => {
      receivedOptions.push(mapOptions);
      if (options.createMap) return options.createMap(mapOptions);
      const map = new FakeMap(mapOptions);
      maps.push(map);
      return map as any;
    },
  });
  return { ctx, maps, receivedOptions };
}

const container = () => ({}) as unknown as HTMLElement;

describe("MapService（ctx.map）", () => {
  it("attach 基于当前样式初始化地图，updateView/ready 派发视图状态", async () => {
    const { ctx, maps, receivedOptions } = makeCtx();
    const ready = vi.fn();
    const views: MapViewState[] = [];
    ctx.on("map/ready", ready);
    ctx.on("map/view", state => views.push(state));

    // 挂载前修改样式，挂载时应读取最新样式
    ctx.style.changeLayerProperty(0, "paint", "background-color", "#123456");
    expect(ctx.map.attached).toBe(false);
    expect(ctx.map.ready).toBe(false);

    await ctx.map.attach(container());
    expect(maps).toHaveLength(1);
    const map = maps[0];
    expect(ctx.map.attached).toBe(true);
    expect(receivedOptions[0].container).toBeDefined();
    expect(receivedOptions[0].attributionControl).toEqual({ compact: true });
    expect(receivedOptions[0].hash).toBe(true);
    expect(receivedOptions[0].localIdeographFontFamily).toBe(false);
    const transformRequest = receivedOptions[0].transformRequest;
    expect(typeof transformRequest).toBe("function");
    expect(receivedOptions[0].center).toEqual([113.3, 23.127]);
    expect(receivedOptions[0].zoom).toBe(12);
    expect((receivedOptions[0].style as any).layers[0].paint["background-color"]).toBe("#123456");

    expect(ctx.map.zoom).toBe(12);
    expect(ctx.map.center).toEqual([113.3, 23.127]);
    expect(ctx.map.bearing).toBe(0);
    expect(ctx.map.pitch).toBe(0);
    expect(ctx.map.bounds).toEqual([[113.2, 23.1], [113.4, 23.2]]);
    expect(views.at(-1)?.zoom).toBe(12);

    map.emit("load", {});
    expect(ctx.map.ready).toBe(true);
    expect(ready).toHaveBeenCalledTimes(1);
    expect(ready.mock.calls[0][0].ready).toBe(true);

    map.zoom = 14.5;
    map.center = { lng: 114, lat: 24 };
    map.emit("zoom", {});
    expect(ctx.map.zoom).toBe(14.5);
    expect(ctx.map.center).toEqual([114, 24]);
    expect(views.at(-1)?.zoom).toBe(14.5);
  });

  it("controlLocale 传给 MapLibre locale 选项并与显式 mapOptions.locale 合并", async () => {
    const controlLocale = () => ({ "NavigationControl.ZoomIn": "放大", "Zoom:": "缩放：" });
    const ml = makeCtx({ config: { controlLocale } });
    await ml.ctx.map.attach(container());
    expect(ml.receivedOptions[0].locale).toEqual({ "NavigationControl.ZoomIn": "放大", "Zoom:": "缩放：" });

    const withExplicit = makeCtx({
      config: {
        controlLocale,
        mapOptions: { locale: { "NavigationControl.ZoomIn": "自定义放大", "Extra.Key": "额外" } },
      },
    });
    await withExplicit.ctx.map.attach(container());
    expect(withExplicit.receivedOptions[0].locale).toEqual({
      "NavigationControl.ZoomIn": "自定义放大",
      "Zoom:": "缩放：",
      "Extra.Key": "额外",
    });
  });

  it("空样式补预览背景层且不污染 StyleService；样式变化自动 setStyle 并使用 dirtyStyle", async () => {
    const { ctx, maps, receivedOptions } = makeCtx({ initialStyle: makeStyle([]) });
    await ctx.map.attach(container());
    const map = maps[0];
    const initialStyle = receivedOptions[0].style as any;
    expect(initialStyle.layers).toHaveLength(1);
    expect(initialStyle.layers[0]).toMatchObject({
      id: PREVIEW_BACKGROUND_LAYER_ID,
      type: "background",
      paint: { "background-color": "#eef2f6" },
    });
    expect(ctx.style.style.layers).toHaveLength(0);

    // 合法修改：自动 setStyle
    ctx.style.updateStyle(demoStyle());
    expect(map.styleCalls).toHaveLength(1);
    expect((map.styleCalls[0] as any).layers).toHaveLength(2);

    // 非法属性：预览样式改用 dirtyStyle（剔除非法属性），原样式保留非法值
    ctx.style.changeLayerProperty(1, "paint", "fill-color", 123);
    expect(ctx.style.dirtyStyle).toBeTruthy();
    const applied = map.styleCalls.at(-1) as any;
    expect(applied.layers[1].paint).not.toHaveProperty("fill-color");
    expect((ctx.style.style.layers[1] as any).paint["fill-color"]).toBe(123);
  });

  it("根级 layers 畸形时仍可挂载预览并补背景层，检查器模式也不崩溃", async () => {
    const badStyle = ensureStyleValidity({
      version: 8,
      id: "bad-layers",
      sources: { places: { type: "geojson", data: { type: "FeatureCollection", features: [] } } },
      layers: null,
    } as any);
    const { ctx, maps, receivedOptions } = makeCtx({ initialStyle: badStyle });
    await ctx.map.attach(container());

    expect((receivedOptions[0].style as any).layers.map((layer: any) => layer.id)).toEqual([
      PREVIEW_BACKGROUND_LAYER_ID,
    ]);
    expect((ctx.style.style as any).layers).toBeNull();
    expect(ctx.style.layers).toEqual([]);

    expect(() => ctx.map.setInspectMode(true)).not.toThrow();
    expect(ctx.map.getActiveStyle().layers.map(layer => layer.id)).toEqual([INSPECT_BACKGROUND_LAYER_ID]);
    expect((ctx.style.style as any).layers).toBeNull();
    expect(maps).toHaveLength(1);
  });

  it("state/font-faces 自有 constructor 键时跳过 MapLibre 内部样式校验，普通状态变更恢复校验", async () => {
    const withConstructor = makeStyle([
      { id: "bg", type: "background" },
    ], {
      state: {
        ["__proto__"]: { default: 1 },
        constructor: { default: 2 },
        primary: { default: "#fff" },
      },
    } as any);
    const { ctx, maps, receivedOptions } = makeCtx({ initialStyle: withConstructor });
    await ctx.map.attach(container());
    expect(receivedOptions[0].validateStyle).toBe(false);
    const map = maps[0];

    // 移除 constructor 键后刷新：普通样式恢复引擎校验
    ctx.style.setGlobalStateVariables([{ key: "primary", value: "#fff" }]);
    expect(map.styleOptionsCalls.at(-1)).toEqual({ validate: true });
    expect((map.styleCalls.at(-1) as any).state).toEqual({ primary: { default: "#fff" } });

    // 再添加 constructor 键：刷新时跳过引擎校验，并保留完整 state 供 MapLibre 全局状态使用
    ctx.style.setGlobalStateVariables([{ key: "primary", value: "#fff" }, { key: "constructor", value: 9 }]);
    expect(map.styleOptionsCalls.at(-1)).toEqual({ validate: false });
    const applied = map.styleCalls.at(-1) as any;
    expect(Object.prototype.hasOwnProperty.call(applied.state, "constructor")).toBe(true);
    expect(applied.state.constructor).toEqual({ default: 9 });

    // font-faces 映射自有 constructor 键同样绕过误判，普通字体映射恢复校验
    ctx.style.updateStyle(makeStyle([{ id: "bg", type: "background" }], {
      "font-faces": { constructor: "https://example.com/constructor.ttf" },
    } as any));
    expect(map.styleOptionsCalls.at(-1)).toEqual({ validate: false });
    ctx.style.updateStyle(makeStyle([{ id: "bg", type: "background" }], {
      "font-faces": { Regular: [{ url: "https://example.com/regular.ttf", "unicode-range": ["U+0-FF"] }] },
    } as any));
    expect(map.styleOptionsCalls.at(-1)).toEqual({ validate: true });
  });

  it("应用样式前解析 metadata 访问令牌（含 Stadia api_key），不污染原始样式并随令牌更新刷新", async () => {
    const tokenStyle = makeStyle([
      { id: "water", type: "fill", source: "stadia_outdoors", "source-layer": "water", paint: { "fill-color": "#00f" } },
    ], {
      metadata: {
        "maputnik:stadia_access_token": "stadia-test-token",
        "maputnik:openmaptiles_access_token": "omt-token",
      },
      glyphs: "https://api.maptiler.com/fonts/{fontstack}/{range}.pbf?key={key}",
      sources: {
        stadia_outdoors: { type: "vector", url: "https://tiles.stadiamaps.com/data/openmaptiles.json" },
        openmaptiles: { type: "vector", url: "https://api.maptiler.com/tiles/v3-openmaptiles/tiles.json?key={key}" },
      },
    });
    const { ctx, maps, receivedOptions } = makeCtx({ initialStyle: tokenStyle });
    expect((ctx.style.style.sources.stadia_outdoors as any).url).toBe("https://tiles.stadiamaps.com/data/openmaptiles.json");

    await ctx.map.attach(container());
    const map = maps[0];
    const initial = receivedOptions[0].style as any;
    expect(initial.sources.stadia_outdoors.url).toBe("https://tiles.stadiamaps.com/data/openmaptiles.json?api_key=stadia-test-token");
    expect(initial.sources.openmaptiles.url).toBe("https://api.maptiler.com/tiles/v3-openmaptiles/tiles.json?key=omt-token");
    expect(initial.glyphs).toBe("https://api.maptiler.com/fonts/{fontstack}/{range}.pbf?key=omt-token");
    // 仅影响传给地图的副本，原始样式仍需保留占位/无 key 状态
    expect((ctx.style.style.sources.stadia_outdoors as any).url).toBe("https://tiles.stadiamaps.com/data/openmaptiles.json");

    ctx.style.setStyleMetadataProperty("maputnik:stadia_access_token", "new-stadia-token");
    const updated = map.styleCalls.at(-1) as any;
    expect(updated.sources.stadia_outdoors.url).toBe("https://tiles.stadiamaps.com/data/openmaptiles.json?api_key=new-stadia-token");
    expect(updated.sources.stadia_outdoors.url).not.toContain("api_key=stadia-test-token&");

    // 检查器模式同样基于带令牌的样式副本
    ctx.map.setInspectMode(true);
    const inspectStyle = ctx.map.getActiveStyle();
    expect((inspectStyle.sources.stadia_outdoors as any).url).toContain("api_key=new-stadia-token");
  });

  it("空样式在样式设置中修改 center/zoom 时立即 jumpTo；非空样式不移动视口", async () => {
    const { ctx, maps } = makeCtx({ initialStyle: createEmptyStyle() });
    await ctx.map.attach(container());
    const map = maps[0];
    map.cameraCalls.length = 0;

    ctx.style.setStyleProperty("center", [11.2543, 43.7672]);
    expect(map.cameraCalls).toEqual([]);
    ctx.style.setStyleProperty("zoom", 12);
    expect(map.cameraCalls.at(-1)).toEqual(["jumpTo", { center: [11.2543, 43.7672], zoom: 12 }]);

    // 非空样式（含数据源/图层）设置同样根属性时不再自动移动地图视口
    ctx.style.updateStyle(demoStyle());
    map.cameraCalls.length = 0;
    ctx.style.setStyleProperty("center", [10, 20]);
    ctx.style.setStyleProperty("zoom", 8);
    expect(map.cameraCalls).toEqual([]);

    // 检查器模式下不触发视口跳转
    ctx.style.updateStyle(createEmptyStyle());
    ctx.map.setInspectMode(true);
    map.cameraCalls.length = 0;
    ctx.style.setStyleProperty("center", [11.2543, 43.7672]);
    ctx.style.setStyleProperty("zoom", 12);
    expect(map.cameraCalls).toEqual([]);
  });

  it("refreshStyle 抛错时记录错误并派发 map/error + map/view，成功或 clearError 后清空", async () => {
    const { ctx, maps } = makeCtx();
    await ctx.map.attach(container());
    const map = maps[0];
    const errors = vi.fn();
    const views: MapViewState[] = [];
    ctx.on("map/error", errors);
    ctx.on("map/view", state => views.push(state));

    map.styleError = new Error("boom");
    ctx.style.changeLayerProperty(0, "paint", "background-color", "#222222");
    expect(ctx.map.error).toBe("boom");
    expect(errors).toHaveBeenLastCalledWith("boom");
    expect(views.at(-1)?.error).toBe("boom");

    map.styleError = null;
    ctx.style.changeLayerProperty(0, "paint", "background-color", "#333333");
    expect(ctx.map.error).toBe("");
    expect(views.at(-1)?.error).toBe("");

    map.emit("error", { error: { message: "tile failed" } });
    expect(ctx.map.error).toBe("tile failed");
    expect(errors).toHaveBeenLastCalledWith("tile failed");

    ctx.map.clearError();
    expect(ctx.map.error).toBe("");
    expect(views.at(-1)?.error).toBe("");
    // 没有错误时 clearError 不派发多余事件
    const count = views.length;
    ctx.map.clearError();
    expect(views).toHaveLength(count);
  });

  it("相机、控件等交互命令全部委托到底层地图；未挂载时安全 no-op", async () => {
    const { ctx, maps } = makeCtx();
    const control = { onAdd: () => ({}) as HTMLElement, onRemove: () => {} };
    // 未挂载时安全 no-op，不抛错
    expect(() => ctx.map.flyTo({ center: [1, 2] })).not.toThrow();
    expect(() => ctx.map.zoomIn()).not.toThrow();
    expect(() => ctx.map.addControl(control)).not.toThrow();
    expect(() => ctx.map.resize()).not.toThrow();

    await ctx.map.attach(container());
    const map = maps[0];
    ctx.map.flyTo({ center: [1, 2], zoom: 10 });
    ctx.map.easeTo({ center: [3, 4] });
    ctx.map.jumpTo({ zoom: 8 });
    ctx.map.fitBounds([[0, 0], [1, 1]], { padding: 10 });
    ctx.map.zoomIn({ duration: 100 });
    ctx.map.zoomOut({ duration: 200 });
    ctx.map.setZoom(7);
    ctx.map.setCenter([5, 6]);
    ctx.map.setBearing(30);
    ctx.map.setPitch(40);
    ctx.map.resetNorth({ duration: 300 });
    ctx.map.stopAnimation();
    ctx.map.resize();
    ctx.map.addControl(control, "top-right");
    ctx.map.removeControl(control);

    expect(map.cameraCalls).toEqual([
      ["flyTo", { center: [1, 2], zoom: 10 }],
      ["easeTo", { center: [3, 4] }],
      ["jumpTo", { zoom: 8 }],
      ["fitBounds", [[[0, 0], [1, 1]], { padding: 10 }]],
      ["zoomIn", { duration: 100 }],
      ["zoomOut", { duration: 200 }],
      ["setZoom", 7],
      ["setCenter", [5, 6]],
      ["setBearing", 30],
      ["setPitch", 40],
      ["resetNorth", { duration: 300 }],
      ["stop", undefined],
      ["resize", undefined],
    ]);
    expect(map.controls).toEqual([
      ["add", control, "top-right"],
      ["remove", control, undefined],
    ]);
  });

  it("click / dblclick / contextmenu / hover 事件归一化要素并派发", async () => {
    const { ctx, maps } = makeCtx();
    await ctx.map.attach(container());
    const map = maps[0];
    map.features = [
      {
        id: "feature-1",
        source: "places",
        sourceLayer: "pois",
        layer: { id: "pois", source: "places", "source-layer": "pois" },
        properties: { kind: "park", name: "越秀公园" },
        geometry: { type: "Point", coordinates: [113.26, 23.14] },
      } as any,
    ];
    const click = vi.fn();
    const dblclick = vi.fn();
    const contextmenu = vi.fn();
    const hover = vi.fn();
    ctx.on("map/click", click);
    ctx.on("map/dblclick", dblclick);
    ctx.on("map/contextmenu", contextmenu);
    ctx.on("map/hover", hover);

    map.emit("click", { point: { x: 10, y: 20 }, lngLat: { lng: 113.3, lat: 23.127 } });
    expect(click).toHaveBeenCalledTimes(1);
    expect(click.mock.calls[0][0]).toEqual({
      lngLat: [113.3, 23.127],
      point: { x: 10, y: 20 },
      features: [
        {
          id: "feature-1",
          layerId: "pois",
          source: "places",
          sourceLayer: "pois",
          properties: { kind: "park", name: "越秀公园" },
          geometry: { type: "Point", coordinates: [113.26, 23.14] },
        },
      ],
    });
    expect(map.queryCalls.at(-1)).toEqual([[10, 20], undefined]);

    map.emit("dblclick", { point: { x: 1, y: 2 }, lngLat: { lng: 1, lat: 2 } });
    expect(dblclick).toHaveBeenCalledTimes(1);
    expect(dblclick.mock.calls[0][0].point).toEqual({ x: 1, y: 2 });

    map.emit("contextmenu", { point: { x: 3, y: 4 }, lngLat: { lng: 3, lat: 4 } });
    expect(contextmenu).toHaveBeenCalledTimes(1);
    expect(contextmenu.mock.calls[0][0].lngLat).toEqual([3, 4]);

    map.emit("mousemove", { point: { x: 5, y: 6 }, lngLat: { lng: 5, lat: 6 } });
    expect(hover).toHaveBeenLastCalledWith({
      lngLat: [5, 6],
      point: { x: 5, y: 6 },
      features: click.mock.calls[0][0].features,
    });
    map.emit("mouseout", {});
    expect(hover).toHaveBeenLastCalledWith(null);
  });

  it("queryFeatures / project / unproject 委托地图并在未挂载或查询异常时安全返回", async () => {
    const { ctx, maps } = makeCtx();
    expect(ctx.map.queryFeatures()).toEqual([]);
    expect(ctx.map.project([1, 2])).toBeNull();
    expect(ctx.map.unproject({ x: 1, y: 2 })).toBeNull();

    await ctx.map.attach(container());
    const map = maps[0];
    map.features = [
      {
        id: 7,
        source: "places",
        sourceLayer: "water",
        layer: { id: "water", source: "places", "source-layer": "water" },
        properties: { name: "珠江" },
        geometry: null,
      } as any,
    ];

    const features = ctx.map.queryFeatures({ x: 9, y: 8 }, { layers: ["water"] });
    expect(map.queryCalls.at(-1)).toEqual([[9, 8], { layers: ["water"] }]);
    expect(features).toEqual([
      {
        id: 7,
        layerId: "water",
        source: "places",
        sourceLayer: "water",
        properties: { name: "珠江" },
        geometry: null,
      },
    ]);

    expect(ctx.map.queryFeatures({ layers: ["water"] })).toHaveLength(1);
    map.queryCalls.length = 0;
    expect(ctx.map.queryFeatures([10, 20])).toHaveLength(1);
    expect(map.queryCalls.at(-1)).toEqual([[10, 20], undefined]);
    map.queryError = new Error("not ready");
    expect(ctx.map.queryFeatures({ x: 1, y: 1 })).toEqual([]);

    expect(ctx.map.project([113.3, 23.127])).toEqual({ x: 111, y: 222 });
    expect(ctx.map.unproject({ x: 10, y: 20 })).toEqual([113.5, 23.2]);

    map.queryError = null;
    map.sourceFeatures.set("places:water", [
      { source: "places", sourceLayer: "water", properties: { name: "珠江" } },
    ]);
    expect(ctx.map.querySourceFeatures("places", { sourceLayer: "water" })).toEqual([
      {
        id: undefined,
        layerId: "",
        layerType: undefined,
        source: "places",
        sourceLayer: "water",
        properties: { name: "珠江" },
        geometry: null,
      },
    ]);
    expect(map.sourceQueryCalls.at(-1)).toEqual(["places", { sourceLayer: "water" }]);
    map.queryError = new Error("source not ready");
    expect(ctx.map.querySourceFeatures("places", { sourceLayer: "water" })).toEqual([]);
  });

  it("data 事件探测 vector layers / 字段，经 layerWatcherPlugin 合并到 sourceCatalog，源变化或 detach 清空", async () => {
    const vectorStyle = makeStyle([
      { id: "bg", type: "background", paint: { "background-color": "#f0f0f0" } },
      { id: "water", type: "fill", source: "places", "source-layer": "water", paint: { "fill-color": "#00f" } },
    ], {
      sources: {
        places: { type: "vector", url: "https://example.com/tiles.json" },
      },
    });
    const { ctx, maps } = makeCtx({
      initialStyle: vectorStyle,
      config: { sourceAnalysisThrottleMs: 0 },
    });
    ctx.plugin(layerWatcherPlugin);
    const analyses: any[] = [];
    ctx.on("map/vectorlayers", analysis => analyses.push(analysis));
    const sourcesChanged = vi.fn();
    ctx.on("style/sources", sourcesChanged);

    await ctx.map.attach(container());
    const map = maps[0];
    map.style = { tileManagers: { places: { _source: { vectorLayerIds: ["water", "road"] } } } };
    map.sourceFeatures.set("places:water", [
      { properties: { class: "river", name: "珠江" } },
      { properties: { class: "lake", depth: 2 } },
    ]);
    map.sourceFeatures.set("places:road", [
      { properties: { kind: "primary" } },
    ]);

    // 非 source tile 的 data 事件不触发探测
    map.emit("data", { dataType: "source" });
    expect(analyses).toHaveLength(0);

    map.emit("data", { dataType: "source", tile: {} });
    expect(analyses).toHaveLength(1);
    expect(analyses[0]).toEqual({
      sources: { places: ["water", "road"] },
      fields: {
        places: {
          water: ["class", "name", "depth"],
          road: ["kind"],
        },
      },
    });
    expect(ctx.style.sourceCatalog.places.layers).toEqual(["water", "road"]);
    expect(ctx.style.sourceCatalog.places.fields).toEqual({
      water: ["class", "name", "depth"],
      road: ["kind"],
    });
    expect(ctx.style.getFilterProperties(1)).toEqual(["class", "name", "depth"]);
    expect(ctx.map.getSourceAnalysis()).toEqual(analyses[0]);

    // 重复事件且结果未变化时不重复派发
    map.emit("data", { dataType: "source", tile: {} });
    expect(analyses).toHaveLength(1);

    // 无关图层编辑不清空运行时目录
    ctx.style.changeLayerProperty(1, "paint", "fill-color", "#123456");
    expect(ctx.style.sourceCatalog.places.fields?.water).toEqual(["class", "name", "depth"]);

    // 修改 source 定义时清空动态探测结果，等待新瓦片加载后重新探测
    ctx.style.changeSource("places", { type: "vector", url: "https://example.com/other.json" } as any);
    expect(ctx.style.sourceCatalog.places.layers).toEqual([]);
    expect(ctx.style.sourceCatalog.places.fields).toEqual({});
    expect(ctx.map.getSourceAnalysis()).toEqual({ sources: {}, fields: {} });

    // detach 时也会清理
    map.emit("data", { dataType: "source", tile: {} });
    expect(ctx.style.sourceCatalog.places.layers).toEqual(["water", "road"]);
    ctx.map.detach();
    expect(ctx.style.sourceCatalog.places.layers).toEqual([]);
    expect(ctx.style.sourceCatalog.places.fields).toEqual({});
    expect(sourcesChanged).toHaveBeenCalled();
  });

  it("运行时探测节流：间隔内的事件合并到尾部执行", async () => {
    vi.useFakeTimers();
    try {
      const vectorStyle = makeStyle([
        { id: "water", type: "fill", source: "places", "source-layer": "water", paint: { "fill-color": "#00f" } },
      ], {
        sources: { places: { type: "vector", url: "https://example.com/tiles.json" } },
      });
      const { ctx, maps } = makeCtx({
        initialStyle: vectorStyle,
        config: { sourceAnalysisThrottleMs: 5000 },
      });
      await ctx.map.attach(container());
      const map = maps[0];
      map.style = { tileManagers: { places: { _source: { vectorLayerIds: ["water"] } } } };
      map.sourceFeatures.set("places:water", [{ properties: { class: "river" } }]);

      map.emit("data", { dataType: "source", tile: {} });
      expect(ctx.map.getSourceAnalysis().fields.places.water).toEqual(["class"]);

      map.sourceFeatures.set("places:water", [{ properties: { class: "river", name: "珠江" } }]);
      map.emit("data", { dataType: "source", tile: {} });
      map.emit("data", { dataType: "source", tile: {} });
      expect(ctx.map.getSourceAnalysis().fields.places.water).toEqual(["class"]);
      expect(map.sourceQueryCalls.length).toBe(1); // 首次立即探测 1 次；间隔内的事件尚未执行

      vi.advanceTimersByTime(5000);
      expect(ctx.map.getSourceAnalysis().fields.places.water).toEqual(["class", "name"]);
      expect(map.sourceQueryCalls.length).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("重复 attach 同一容器幂等；切换容器会卸载旧地图；资源移除后状态重置", async () => {
    const { ctx, maps } = makeCtx();
    const containerA = container();
    const containerB = container();

    await ctx.map.attach(containerA);
    await ctx.map.attach(containerA);
    expect(maps).toHaveLength(1);

    await ctx.map.attach(containerB);
    expect(maps).toHaveLength(2);
    expect(maps[0].removed).toBe(1);
    expect(maps[1].removed).toBe(0);
    expect(ctx.map.attached).toBe(true);

    ctx.map.detach();
    expect(maps[1].removed).toBe(1);
    expect(ctx.map.attached).toBe(false);
    expect(ctx.map.ready).toBe(false);
    expect(ctx.map.bounds).toBeNull();
    expect(ctx.map.error).toBe("");
    // 重复 detach 不报错
    expect(() => ctx.map.detach()).not.toThrow();
  });

  it("异步创建地图期间 detach 会销毁迟到的实例；地图创建失败记录错误", async () => {
    let resolveMap!: (value: any) => void;
    const pending = new Promise<any>((resolve) => {
      resolveMap = resolve;
    });
    const ctx = new Context();
    ctx.plugin(SpecService);
    ctx.plugin(StyleService, { initialStyle: demoStyle() });
    ctx.plugin(MapService, { createMap: () => pending });

    const attachPromise = ctx.map.attach(container());
    ctx.map.detach();
    const lateMap = new FakeMap({ container: container() } as MapOptions);
    resolveMap(lateMap);
    await attachPromise;
    expect(lateMap.removed).toBe(1);
    expect(ctx.map.attached).toBe(false);

    const ctx2 = new Context();
    ctx2.plugin(SpecService);
    ctx2.plugin(StyleService, { initialStyle: demoStyle() });
    ctx2.plugin(MapService, {
      createMap: () => {
        throw new Error("init failed");
      },
    });
    const errors = vi.fn();
    ctx2.on("map/error", errors);
    await ctx2.map.attach(container());
    expect(ctx2.map.attached).toBe(false);
    expect(ctx2.map.error).toBe("init failed");
    expect(errors).toHaveBeenCalledWith("init failed");
  });

  it("queryHoverFeatures=false 时不派发 hover 事件", async () => {
    const { ctx, maps } = makeCtx({ config: { queryHoverFeatures: false } });
    await ctx.map.attach(container());
    const map = maps[0];
    const hover = vi.fn();
    ctx.on("map/hover", hover);
    map.emit("mousemove", { point: { x: 1, y: 2 }, lngLat: { lng: 1, lat: 2 } });
    map.emit("mouseout", {});
    expect(hover).not.toHaveBeenCalled();
  });
});
describe("MapService PMTiles 源适配", () => {
  function pmtilesStyle(url: string): StyleSpecificationWithId {
    return makeStyle([
      { id: "bg", type: "background", paint: { "background-color": "#fff" } },
      { id: "earth", type: "fill", source: "firenze", "source-layer": "earth", paint: { "fill-color": "#ccc" } },
    ], {
      sources: {
        firenze: { type: "vector", url },
      },
    });
  }

  it("MapLibre 挂载时把原始 .pmtiles URL 归一化为 pmtiles:// 协议地址", async () => {
    const { ctx, receivedOptions } = makeCtx({
      initialStyle: pmtilesStyle("https://example.com/firenze.pmtiles"),
    });
    await ctx.map.attach(container());
    expect((receivedOptions[0].style as any).sources.firenze.url).toBe(
      "pmtiles://https://example.com/firenze.pmtiles",
    );
    ctx.map.detach();
  });

  it("MapLibre 已有 pmtiles:// 地址保持协议并可随 refreshStyle 更新", async () => {
    const { ctx, maps, receivedOptions } = makeCtx({
      initialStyle: pmtilesStyle("pmtiles://https://example.com/firenze.pmtiles"),
    });
    await ctx.map.attach(container());
    expect((receivedOptions[0].style as any).sources.firenze.url).toBe(
      "pmtiles://https://example.com/firenze.pmtiles",
    );
    ctx.style.changeSource("firenze", {
      type: "vector",
      url: "pmtiles://https://example.com/other.pmtiles",
    } as any);
    ctx.map.refreshStyle();
    const lastStyle = maps[0].styleCalls.at(-1);
    expect(lastStyle.sources.firenze.url).toBe(
      "pmtiles://https://example.com/other.pmtiles",
    );
    ctx.map.detach();
  });
});

describe("MapService 原型同名目录键", () => {
  it("data 事件分析 prototype 同名 vector layer 时保留自有字段目录并可查询过滤器属性", async () => {
    const vectorStyle = makeStyle([
      { id: "bg", type: "background", paint: { "background-color": "#f0f0f0" } },
      { id: "water", type: "fill", source: "places", "source-layer": "constructor", paint: { "fill-color": "#00f" } },
    ], {
      sources: {
        places: { type: "vector", url: "https://example.com/tiles.json" },
      },
    });
    const { ctx, maps } = makeCtx({
      initialStyle: vectorStyle,
      config: { sourceAnalysisThrottleMs: 0 },
    });
    ctx.plugin(layerWatcherPlugin);

    await ctx.map.attach(container());
    const map = maps[0];
    map.style = {
      tileManagers: {
        places: { _source: { vectorLayerIds: ["constructor", "toString", "__proto__"] } },
      },
    };
    map.sourceFeatures.set("places:constructor", [{ properties: { class: "river" } }]);
    map.sourceFeatures.set("places:toString", [{ properties: { label: "road" } }]);
    map.sourceFeatures.set("places:__proto__", [{ properties: { secret: "hidden" } }]);

    map.emit("data", { dataType: "source", tile: {} });
    const analysis = ctx.map.getSourceAnalysis() as any;
    expect(analysis.sources.places).toEqual(["constructor", "toString", "__proto__"]);
    const analysisFields = analysis.fields.places;
    expect(Object.prototype.hasOwnProperty.call(analysisFields, "__proto__")).toBe(true);
    expect(analysisFields["__proto__"]).toEqual(["secret"]);
    expect(analysisFields.constructor).toEqual(["class"]);
    expect(analysisFields.toString).toEqual(["label"]);

    const catalogFields = ctx.style.sourceCatalog.places.fields!;
    expect(Object.prototype.hasOwnProperty.call(catalogFields, "__proto__")).toBe(true);
    expect(catalogFields["__proto__"]).toEqual(["secret"]);
    expect(catalogFields.constructor).toEqual(["class"]);
    expect(catalogFields.toString).toEqual(["label"]);
    expect(ctx.style.getFilterProperties(1)).toEqual(["class"]);
    expect(({} as any).secret).toBeUndefined();
    ctx.map.detach();
  });
});

describe("MapService 原型同名 source / layer ID 预览重映射", () => {
  const UNSAFE_IDS = new Set(["__proto__", "constructor", "toString", "valueOf", "hasOwnProperty"]);
  const rawUnsafeStyle = (): StyleSpecificationWithId => JSON.parse(`{
    "version": 8,
    "id": "unsafe-preview-ids",
    "center": [113.3, 23.127],
    "zoom": 12,
    "sources": {
      "constructor": { "type": "vector", "url": "https://example.com/tiles.json" },
      "__proto__": { "type": "geojson", "data": { "type": "FeatureCollection", "features": [] } },
      "toString": { "type": "geojson", "data": { "type": "FeatureCollection", "features": [] } }
    },
    "layers": [
      { "id": "constructor", "type": "fill", "source": "constructor", "source-layer": "water", "paint": { "fill-color": "#ff0000" } },
      { "id": "toString", "type": "circle", "source": "__proto__", "paint": { "circle-radius": 5, "circle-color": "#00aa00" } },
      { "id": "__proto__", "type": "circle", "source": "toString", "paint": { "circle-radius": 5, "circle-color": "#0000ff" } }
    ]
  }`) as StyleSpecificationWithId;

  it("GL 预览将原型同名 source / layer ID 重映射为安全 ID，且不修改原始样式与公开预览样式", async () => {
    const unsafeStyle = rawUnsafeStyle();
    const { ctx, receivedOptions } = makeCtx({ initialStyle: unsafeStyle });
    await ctx.map.attach(container());
    const applied = receivedOptions[0].style as any;

    expect(Object.keys(applied.sources)).toHaveLength(3);
    for (const sourceId of Object.keys(applied.sources)) {
      expect(UNSAFE_IDS.has(sourceId)).toBe(false);
      expect(sourceId.startsWith("__maputnik_source_")).toBe(true);
    }
    expect(applied.layers.map((layer: any) => layer.paint["fill-color"] ?? layer.paint["circle-color"])).toEqual([
      "#ff0000", "#00aa00", "#0000ff",
    ]);
    for (const layer of applied.layers) {
      expect(UNSAFE_IDS.has(layer.id)).toBe(false);
      expect(layer.id.startsWith("__maputnik_layer_")).toBe(true);
      expect(Object.prototype.hasOwnProperty.call(applied.sources, layer.source)).toBe(true);
    }
    expect(Object.prototype.hasOwnProperty.call(applied.sources, "__proto__")).toBe(false);

    // 公开样式/原始 StyleService 数据仍保留用户输入的原始 ID
    const publicStyle = ctx.map.getActiveStyle() as any;
    expect(publicStyle.layers.map((layer: any) => layer.id)).toEqual(["constructor", "toString", "__proto__"]);
    expect(Object.prototype.hasOwnProperty.call(publicStyle.sources, "__proto__")).toBe(true);
  });

  it("重映射后要素查询、querySourceFeatures 与矢量图层探测均使用安全 ID 查询并还原原始 ID", async () => {
    const unsafeStyle = rawUnsafeStyle();
    const { ctx, maps, receivedOptions } = makeCtx({
      initialStyle: unsafeStyle,
      config: { sourceAnalysisThrottleMs: 0 },
    });
    await ctx.map.attach(container());
    const map = maps[0];
    const applied = receivedOptions[0].style as any;
    const [layerA, layerB, layerC] = applied.layers;
    expect([layerA.paint["fill-color"], layerB.paint["circle-color"], layerC.paint["circle-color"]]).toEqual([
      "#ff0000", "#00aa00", "#0000ff",
    ]);

    map.features = [
      {
        id: 1,
        source: layerB.source,
        layer: { id: layerB.id, source: layerB.source, type: "circle" },
        properties: { name: "p" },
        geometry: null,
      } as any,
    ];
    const queried = ctx.map.queryFeatures({ x: 1, y: 2 }, { layers: ["toString"] });
    expect(map.queryCalls.at(-1)).toEqual([[1, 2], { layers: [layerB.id] }]);
    expect(queried).toHaveLength(1);
    expect(queried[0]).toMatchObject({ id: 1, layerId: "toString", source: "__proto__" });

    map.sourceFeatures.set(`${layerC.source}:water`, [
      { source: layerC.source, properties: { depth: 2 } },
    ]);
    const sourceFeatures = ctx.map.querySourceFeatures("toString", { sourceLayer: "water" });
    expect(map.sourceQueryCalls.at(-1)).toEqual([layerC.source, { sourceLayer: "water" }]);
    expect(sourceFeatures[0]).toMatchObject({ source: "toString", properties: { depth: 2 } });

    // 运行时探测：tileManagers 以安全预览 ID 为键，报告给上层时还原原始 source ID
    map.style = {
      tileManagers: {
        [layerA.source]: { _source: { vectorLayerIds: ["water", "road"] } },
      },
    };
    map.sourceFeatures.set(`${layerA.source}:water`, [{ properties: { class: "river" } }]);
    map.sourceFeatures.set(`${layerA.source}:road`, [{ properties: { kind: "primary" } }]);
    map.emit("data", { dataType: "source", tile: {} });
    expect(ctx.map.getSourceAnalysis()).toEqual({
      sources: { constructor: ["water", "road"] },
      fields: { constructor: { water: ["class"], road: ["kind"] } },
    });
    expect(map.sourceQueryCalls.at(-1)?.[0]).toBe(layerA.source);
  });

  it("检查器模式重映射不安全图层 ID，并在查询结果中还原高亮图层与普通图层的原始 ID", async () => {
    const unsafeStyle = rawUnsafeStyle();
    const { ctx, maps } = makeCtx({ initialStyle: unsafeStyle });
    await ctx.map.attach(container());
    const map = maps[0];
    ctx.style.selectLayerById("constructor");
    ctx.map.setInspectMode(true);
    const inspectApplied = map.styleCalls.at(-1) as any;
    for (const layer of inspectApplied.layers) {
      expect(UNSAFE_IDS.has(layer.id)).toBe(false);
      if (layer.source) expect(UNSAFE_IDS.has(layer.source)).toBe(false);
    }
    const baseLayer = inspectApplied.layers.find((layer: any) => layer.type === "fill");
    const highlightLayer = inspectApplied.layers.find((layer: any) => layer.id.endsWith("__highlight"));
    expect(baseLayer.id.startsWith("__maputnik_layer_")).toBe(true);
    expect(highlightLayer.id).toBe("constructor__highlight");

    map.features = [
      {
        id: 1,
        source: baseLayer.source,
        layer: { id: baseLayer.id, source: baseLayer.source, type: "fill" },
        properties: {},
        geometry: null,
      } as any,
      {
        id: 1,
        source: highlightLayer.source,
        layer: { id: highlightLayer.id, source: highlightLayer.source, type: "fill" },
        properties: {},
        geometry: null,
      } as any,
    ];
    const queried = ctx.map.queryFeatures({ x: 3, y: 4 }, { layers: ["constructor"] });
    expect(map.queryCalls.at(-1)).toEqual([[3, 4], { layers: [baseLayer.id] }]);
    expect(queried.map(feature => feature.layerId)).toEqual(["constructor", "constructor"]);
    expect(queried.every(feature => feature.source === "constructor")).toBe(true);
  });

  it("仅 source ID 为原型同名、图层 ID 安全时仍重写 layer.source 引用", async () => {
    const style = JSON.parse(`{
      "version": 8,
      "id": "unsafe-source-safe-layer-ids",
      "sources": {
        "constructor": { "type": "geojson", "data": { "type": "FeatureCollection", "features": [] } },
        "__proto__": { "type": "geojson", "data": { "type": "FeatureCollection", "features": [] } },
        "safe": { "type": "geojson", "data": { "type": "FeatureCollection", "features": [] } }
      },
      "layers": [
        { "id": "layerA", "type": "circle", "source": "constructor", "paint": { "circle-color": "#f00" } },
        { "id": "layerB", "type": "circle", "source": "__proto__", "paint": { "circle-color": "#0f0" } },
        { "id": "layerC", "type": "circle", "source": "safe", "paint": { "circle-color": "#00f" } }
      ]
    }`) as StyleSpecificationWithId;
    const { ctx, receivedOptions } = makeCtx({ initialStyle: style });
    await ctx.map.attach(container());
    const applied = receivedOptions[0].style as any;

    expect(applied.layers.map((layer: any) => layer.id)).toEqual(["layerA", "layerB", "layerC"]);
    for (const layer of applied.layers) {
      expect(UNSAFE_IDS.has(layer.source)).toBe(false);
      expect(Object.prototype.hasOwnProperty.call(applied.sources, layer.source)).toBe(true);
    }
    expect(applied.layers[0].source.startsWith("__maputnik_source_")).toBe(true);
    expect(applied.layers[1].source.startsWith("__maputnik_source_")).toBe(true);
    expect(applied.layers[2].source).toBe("safe");
    expect(Object.prototype.hasOwnProperty.call(applied.sources, "__proto__")).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(applied.sources, "constructor")).toBe(false);

    // 公开样式仍保留用户输入的原始 source ID
    const publicStyle = ctx.map.getActiveStyle() as any;
    expect(publicStyle.layers.map((layer: any) => layer.source)).toEqual(["constructor", "__proto__", "safe"]);
  });

  it("仅图层 ID 为原型同名、source ID 安全时只重映射图层 ID 并保留 source 引用", async () => {
    const style = JSON.parse(`{
      "version": 8,
      "id": "safe-sources-unsafe-layer-ids",
      "sources": { "safe": { "type": "geojson", "data": { "type": "FeatureCollection", "features": [] } } },
      "layers": [
        { "id": "constructor", "type": "circle", "source": "safe", "paint": { "circle-color": "#f00" } },
        { "id": "toString", "type": "circle", "source": "safe", "paint": { "circle-color": "#0f0" } }
      ]
    }`) as StyleSpecificationWithId;
    const { ctx, receivedOptions } = makeCtx({ initialStyle: style });
    await ctx.map.attach(container());
    const applied = receivedOptions[0].style as any;

    expect(Object.keys(applied.sources)).toEqual(["safe"]);
    for (const layer of applied.layers) {
      expect(UNSAFE_IDS.has(layer.id)).toBe(false);
      expect(layer.id.startsWith("__maputnik_layer_")).toBe(true);
      expect(layer.source).toBe("safe");
    }
    expect((ctx.map.getActiveStyle() as any).layers.map((layer: any) => layer.id)).toEqual(["constructor", "toString"]);
  });

  it("OpenLayers 预览同样重映射原型同名 source / layer ID，并在查询、事件与样式刷新后还原原始 ID", async () => {
    const olStyle = (): StyleSpecificationWithId => {
      const style = rawUnsafeStyle();
      (style as any).metadata = { "maputnik:renderer": "ol" };
      return style;
    };
    let callbacks: any;
    const attached: any[] = [];
    const setStyles: any[] = [];
    const queryCalls: Array<[any, any]> = [];
    const currentStyle = () => setStyles.at(-1) ?? attached.at(-1);
    const backend = {
      attach: async (_container: HTMLElement, style: any) => { attached.push(style); },
      detach: () => {},
      setStyle: (style: any) => { setStyles.push(style); },
      flyTo: () => {}, easeTo: () => {}, jumpTo: () => {}, fitBounds: () => {},
      zoomIn: () => {}, zoomOut: () => {}, setZoom: () => {}, setCenter: () => {},
      setBearing: () => {}, setPitch: () => {}, resetNorth: () => {}, stop: () => {},
      resize: () => {},
      queryFeatures: (geometry?: any, options?: any) => {
        queryCalls.push([geometry, options]);
        const layer = currentStyle().layers[0];
        return [{
          id: 1,
          layerId: layer.id,
          layerType: layer.type,
          source: layer.source,
          sourceLayer: layer["source-layer"],
          properties: { class: "river" },
          geometry: null,
        }];
      },
      project: () => null,
      unproject: () => null,
    };
    const { ctx } = makeCtx({
      initialStyle: olStyle(),
      config: {
        createOpenLayersBackend: (cb: any) => {
          callbacks = cb;
          return backend as any;
        },
      },
    });
    await ctx.map.attach(container());
    const applied = attached[0] as any;
    expect(applied.layers).toHaveLength(3);
    for (const sourceId of Object.keys(applied.sources)) {
      expect(UNSAFE_IDS.has(sourceId)).toBe(false);
      expect(sourceId.startsWith("__maputnik_source_")).toBe(true);
    }
    for (const layer of applied.layers) {
      expect(UNSAFE_IDS.has(layer.id)).toBe(false);
      expect(layer.id.startsWith("__maputnik_layer_")).toBe(true);
      expect(Object.prototype.hasOwnProperty.call(applied.sources, layer.source)).toBe(true);
    }
    expect((ctx.map.getActiveStyle() as any).layers.map((layer: any) => layer.id)).toEqual(["constructor", "toString", "__proto__"]);

    const queried = ctx.map.queryFeatures({ x: 1, y: 2 }, { layers: ["constructor"] });
    expect(queryCalls.at(-1)?.[1]).toEqual({ layers: [applied.layers[0].id] });
    expect(queried[0]).toMatchObject({ layerId: "constructor", source: "constructor", sourceLayer: "water" });

    const clicks: any[] = [];
    ctx.on("map/click", (event: any) => clicks.push(event));
    callbacks.onFeatureEvent("click", [113.3, 23.127], { x: 1, y: 2 });
    expect(clicks.at(-1).features[0]).toMatchObject({ layerId: "constructor", source: "constructor" });

    // 样式变化后 OL 收到的新样式仍按当前映射重写前缀/引用；查询继续还原为新映射对应的原始 ID
    ctx.style.updateStyle(olStyle());
    expect(setStyles.length).toBeGreaterThan(0);
    const refreshed = setStyles.at(-1) as any;
    for (const layer of refreshed.layers) {
      expect(UNSAFE_IDS.has(layer.id)).toBe(false);
      expect(Object.prototype.hasOwnProperty.call(refreshed.sources, layer.source)).toBe(true);
    }
    const queriedAgain = ctx.map.queryFeatures({ x: 1, y: 2 }, { layers: ["constructor"] });
    expect(queryCalls.at(-1)?.[1]).toEqual({ layers: [refreshed.layers[0].id] });
    expect(queriedAgain[0]).toMatchObject({ layerId: "constructor", source: "constructor" });

    ctx.map.detach();
  });
});
