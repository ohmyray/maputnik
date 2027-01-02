// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { Context } from "cordis";
import { SpecService, StyleService } from "@maputnik/cordis";
import { ensureStyleValidity } from "@maputnik/core";
import type { StyleSpecificationWithId } from "@maputnik/core";
import {
  MAPBOX_ACCESS_TOKEN_REQUIRED_ERROR,
  MapService,
  engineFromStyle,
  loadMapboxGl113FromScript,
  loadMapboxGlScript,
  mapboxTokenFromStyle,
  rendererFromStyle,
} from "./index";
import type {
  MapboxGlRuntime,
  MapServiceConfig,
  MapViewState,
} from "./index";

function makeStyle(metadata?: Record<string, any>): StyleSpecificationWithId {
  return ensureStyleValidity({
    version: 8,
    id: "mapbox-test-style",
    center: [113.3, 23.127],
    zoom: 11,
    metadata: metadata
      ? { ...metadata }
      : undefined,
    sources: {
      places: {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      },
    },
    layers: [
      { id: "bg", type: "background", paint: { "background-color": "#fff" } },
      { id: "water", type: "fill", source: "places", paint: { "fill-color": "#00f" } },
    ],
  } as any);
}

class FakeMapboxMap {
  readonly options: any;
  readonly listeners = new Map<string, Array<(event: any) => void>>();
  readonly styleCalls: any[] = [];
  readonly controls: any[][] = [];
  readonly cameraCalls: Array<[string, any]> = [];
  readonly queryCalls: Array<[any, any]> = [];
  readonly sourceQueryCalls: Array<[string, any]> = [];
  style: any = { sourceCaches: {} };
  sourceFeatures = new Map<string, any[]>();
  removed = 0;
  styleError: Error | null = null;
  queryError: Error | null = null;
  features: any[] = [];
  readonly canvasAttrs: Record<string, string> = {};
  zoom: number;
  center: { lng: number; lat: number };
  bearing = 0;
  pitch = 0;
  bounds: [[number, number], [number, number]] = [[113.2, 23.1], [113.4, 23.2]];
  showTileBoundaries = false;
  showCollisionBoxes = false;
  showOverdrawInspector = false;
  maxZoom = 22;
  projectResult = { x: 42, y: 84 };
  unprojectResult = { lng: 113.5, lat: 23.2 };

  constructor(options: any) {
    this.options = options;
    this.zoom = typeof options.zoom === "number" ? options.zoom : 11;
    const center = options.center;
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

  getCanvas() {
    return {
      setAttribute: (name: string, value: string) => {
        this.canvasAttrs[name] = value;
      },
    };
  }

  setStyle(style: any): void {
    if (this.styleError) throw this.styleError;
    this.styleCalls.push(style);
  }

  setMaxZoom(zoom: number): void {
    this.maxZoom = zoom;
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

  project() {
    return { ...this.projectResult };
  }

  unproject() {
    return { ...this.unprojectResult };
  }
}

class FakeMapboxNavigationControl {
  readonly options: any;
  constructor(options?: any) {
    this.options = options;
  }
}

interface SetupOptions {
  initialStyle?: StyleSpecificationWithId;
  config?: Omit<MapServiceConfig, "createMap" | "loadMapboxGl">;
  loader?: () => Promise<MapboxGlRuntime>;
  loader113?: () => Promise<MapboxGlRuntime>;
  loaderWebgl2?: () => Promise<MapboxGlRuntime>;
}

function setup(options: SetupOptions = {}) {
  const ctx = new Context();
  ctx.plugin(SpecService);
  ctx.plugin(StyleService, {
    initialStyle: options.initialStyle ?? makeStyle({
      "maputnik:renderer": "mapboxgl",
      "maputnik:mapbox_access_token": "pk.test",
    }),
  });
  const maps: FakeMapboxMap[] = [];
  const libremaps: any[] = [];
  const runtimes: MapboxGlRuntime[] = [];
  const createRuntime = async () => {
    const BaseVectorTileSource = class {};
    const Style = class {
      static types = new Map<string, any>([["vector", BaseVectorTileSource]]);
      static getSourceType(name: string) {
        return this.types.get(name);
      }
      static setSourceType(name: string, sourceType: any) {
        this.types.set(name, sourceType);
      }
    };
    const runtime = {
      Map: class extends FakeMapboxMap {
        constructor(mapOptions: any) {
          super(mapOptions);
          maps.push(this);
        }
      },
      NavigationControl: FakeMapboxNavigationControl,
      Style,
    } as unknown as MapboxGlRuntime;
    runtimes.push(runtime);
    return runtime;
  };
  const loader = vi.fn(async () => options.loader ? options.loader() : createRuntime());
  const loader113 = vi.fn(async () => options.loader113 ? options.loader113() : createRuntime());
  const loaderWebgl2 = vi.fn(async () => options.loaderWebgl2 ? options.loaderWebgl2() : createRuntime());
  const configuredEngines = options.config?.mapboxGlEngines ?? {};
  ctx.plugin(MapService, {
    ...(options.config ?? {}),
    createMap: (mapOptions: any) => {
      const map = {
        options: mapOptions,
        listeners: new Map<string, Array<(event: any) => void>>(),
        styleCalls: [] as any[],
        controls: [] as any[][],
        removed: 0,
        on(type: string, listener: (event: any) => void) {
          const list = this.listeners.get(type) ?? [];
          list.push(listener);
          this.listeners.set(type, list);
          return this;
        },
        emit(type: string, event: any = {}) {
          for (const listener of this.listeners.get(type) ?? []) listener(event);
        },
        remove() { this.removed++; },
        setStyle(style: any) { this.styleCalls.push(style); },
        getCenter() { return { lng: 113.3, lat: 23.127 }; },
        getZoom() { return 11; },
        getBearing() { return 0; },
        getPitch() { return 0; },
        getBounds() { return { toArray: () => [[113.2, 23.1], [113.4, 23.2]] }; },
        addControl(control: any, position: any) { this.controls.push(["add", control, position]); },
        removeControl(control: any) { this.controls.push(["remove", control, undefined]); },
        queryRenderedFeatures() { return []; },
        project() { return { x: 0, y: 0 }; },
        unproject() { return { lng: 113.3, lat: 23.127 }; },
        flyTo() {}, easeTo() {}, jumpTo() {}, fitBounds() {}, zoomIn() {}, zoomOut() {},
        setZoom() {}, setCenter() {}, setBearing() {}, setPitch() {}, resetNorth() {}, stop() {}, resize() {},
        setMaxZoom() {},
      };
      libremaps.push(map);
      return map as any;
    },
    loadMapboxGl: loader,
    mapboxGlEngines: {
      ...configuredEngines,
      "mapboxgl-1.13": {
        loader: loader113,
        ...(configuredEngines["mapboxgl-1.13"] ?? {}),
      },
      "mapboxgl-1.13-webgl2": {
        loader: loaderWebgl2,
        ...(configuredEngines["mapboxgl-1.13-webgl2"] ?? {}),
      },
    },
  });
  return { ctx, maps, libremaps, loader, loader113, loaderWebgl2, runtimes };
}

const sleep = (ms = 0) => new Promise(resolve => setTimeout(resolve, ms));

describe("rendererFromStyle / mapboxTokenFromStyle", () => {
  it("识别 mapboxgl 渲染器并从 metadata 读取访问令牌", () => {
    expect(rendererFromStyle(makeStyle({ "maputnik:renderer": "mapboxgl" }))).toBe("mapboxgl");
    expect(rendererFromStyle(makeStyle({ "maputnik:renderer": "ol" }))).toBe("ol");
    expect(rendererFromStyle(makeStyle({ "maputnik:renderer": "mlgljs" }))).toBe("mlgljs");
    expect(rendererFromStyle(makeStyle())).toBe("mlgljs");
    expect(rendererFromStyle(makeStyle({ "maputnik:renderer": "unknown" }))).toBe("mlgljs");
    expect(rendererFromStyle(makeStyle({ "maputnik:renderer": "mapboxgl-1.13" }))).toBe("mapboxgl");
    expect(rendererFromStyle(makeStyle({ "maputnik:renderer": "mapboxgl@1.13" }))).toBe("mapboxgl");
    expect(engineFromStyle(makeStyle({ "maputnik:renderer": "mapboxgl" })).id).toBe("mapboxgl");
    expect(engineFromStyle(makeStyle({
      "maputnik:renderer": "mapboxgl",
      "maputnik:renderer_version": "1.13",
    })).id).toBe("mapboxgl-1.13");
    expect(engineFromStyle(makeStyle({
      "maputnik:renderer": "mapboxgl",
      "maputnik:renderer_version": "1.13.2",
    })).id).toBe("mapboxgl-1.13");
    expect(engineFromStyle(makeStyle({ "maputnik:renderer": "mapboxgl@1.13" })).id).toBe("mapboxgl-1.13");
    expect(engineFromStyle(makeStyle({ "maputnik:renderer": "mapboxgl" }), "1.13").id).toBe("mapboxgl-1.13");
    expect(engineFromStyle(makeStyle({
      "maputnik:renderer": "mapboxgl",
      "maputnik:renderer_version": "1.13-webgl2",
    })).id).toBe("mapboxgl-1.13-webgl2");
    expect(engineFromStyle(makeStyle({
      "maputnik:renderer": "mapboxgl",
      "maputnik:renderer_version": "1.13.3-webgl2",
    })).id).toBe("mapboxgl-1.13-webgl2");
    expect(engineFromStyle(makeStyle({ "maputnik:renderer": "mapboxgl@1.13-webgl2" })).id).toBe("mapboxgl-1.13-webgl2");
    expect(engineFromStyle(makeStyle({ "maputnik:renderer": "mapboxgl" }), "webgl2").id).toBe("mapboxgl-1.13-webgl2");
    expect(mapboxTokenFromStyle(makeStyle({ "maputnik:mapbox_access_token": "  pk.style  " }))).toBe("pk.style");
    expect(mapboxTokenFromStyle(makeStyle({ "maputnik:mapbox_access_token": "   " }))).toBeUndefined();
    expect(mapboxTokenFromStyle(makeStyle())).toBeUndefined();
  });
});

describe("MapService Mapbox GL 后端", () => {
  it("按需加载 Mapbox GL 并挂载，优先使用样式 metadata 中的访问令牌", async () => {
    const container = document.createElement("div");
    const { ctx, maps, libremaps, loader } = setup({
      initialStyle: makeStyle({
        "maputnik:renderer": "mapboxgl",
        "maputnik:mapbox_access_token": "pk.style",
      }),
      config: { mapboxAccessToken: "pk.config" },
    });
    const ready = vi.fn();
    const views: MapViewState[] = [];
    ctx.on("map/ready", ready);
    ctx.on("map/view", state => views.push(state));

    await ctx.map.attach(container);
    expect(loader).toHaveBeenCalledTimes(1);
    expect(libremaps).toHaveLength(0);
    expect(maps).toHaveLength(1);
    expect(ctx.map.renderer).toBe("mapboxgl");
    expect(ctx.map.attached).toBe(true);
    const map = maps[0];

    expect(map.options.container).toBe(container);
    expect(map.options.center).toEqual([113.3, 23.127]);
    expect(map.options.zoom).toBe(11);
    expect(map.options.hash).toBe(true);
    expect(map.options.attributionControl).toBe(true);
    expect(map.options.accessToken).toBe("pk.style");
    expect(typeof map.options.transformRequest).toBe("function");
    expect(map.options.transformRequest("/style.json")).toEqual({
      url: `${window.location.origin}/style.json`,
    });
    expect((map.options.style as any).id).toBe("mapbox-test-style");

    expect(ctx.map.zoom).toBe(11);
    expect(ctx.map.center).toEqual([113.3, 23.127]);
    expect(ctx.map.bounds).toEqual([[113.2, 23.1], [113.4, 23.2]]);

    map.emit("load", {});
    expect(ctx.map.ready).toBe(true);
    expect(ready).toHaveBeenCalledTimes(1);
    expect(views.at(-1)?.ready).toBe(true);
    expect(ctx.map.getViewState().bounds).toEqual([[113.2, 23.1], [113.4, 23.2]]);
  });

  it("缺少 Mapbox 访问令牌时不创建地图并给出标记，填写令牌或切换渲染器后自动挂载", async () => {
    const { ctx, maps, loader } = setup({
      initialStyle: makeStyle({ "maputnik:renderer": "mapboxgl" }),
    });
    const container = document.createElement("div");
    await ctx.map.attach(container);
    expect(loader).not.toHaveBeenCalled();
    expect(maps).toHaveLength(0);
    expect(ctx.map.attached).toBe(false);
    expect(ctx.map.error).toBe(MAPBOX_ACCESS_TOKEN_REQUIRED_ERROR);

    // 样式其他变化不触发重复加载
    ctx.style.changeLayerProperty(0, "paint", "background-color", "#123456");
    expect(loader).not.toHaveBeenCalled();
    expect(ctx.map.error).toBe(MAPBOX_ACCESS_TOKEN_REQUIRED_ERROR);

    // 在样式设置里填写令牌后自动挂载
    ctx.style.setStyleMetadataProperty("maputnik:mapbox_access_token", "pk.filled");
    await sleep();
    expect(loader).toHaveBeenCalledTimes(1);
    expect(maps).toHaveLength(1);
    expect(maps[0].options.accessToken).toBe("pk.filled");
    expect(maps[0].options.container).toBe(container);
    expect(ctx.map.error).toBe("");
    expect(ctx.map.attached).toBe(true);

    // 缺少令牌时切换到 MapLibre 也应正常挂载
    const switching = setup({
      initialStyle: makeStyle({ "maputnik:renderer": "mapboxgl" }),
    });
    await switching.ctx.map.attach(container);
    expect(switching.ctx.map.error).toBe(MAPBOX_ACCESS_TOKEN_REQUIRED_ERROR);
    switching.ctx.style.setStyleMetadataProperty("maputnik:renderer", "mlgljs");
    await sleep();
    expect(switching.libremaps).toHaveLength(1);
    expect(switching.ctx.map.renderer).toBe("mlgljs");
    expect(switching.ctx.map.error).toBe("");
  });

  it("无样式令牌时回退到配置令牌或全局令牌；令牌变化时重新挂载", async () => {
    const { ctx, maps, loader } = setup({
      initialStyle: makeStyle({ "maputnik:renderer": "mapboxgl" }),
      config: { mapboxAccessToken: "  pk.config  " },
    });
    const container = document.createElement("div");
    await ctx.map.attach(container);
    expect(maps[0].options.accessToken).toBe("pk.config");

    ctx.style.setStyleMetadataProperty("maputnik:mapbox_access_token", "pk.changed");
    await sleep();
    expect(maps[0].removed).toBe(1);
    expect(maps).toHaveLength(2);
    expect(maps[1].options.accessToken).toBe("pk.changed");
    expect(loader).toHaveBeenCalledTimes(2);

    ctx.style.setStyleMetadataProperty("maputnik:mapbox_access_token", undefined);
    await sleep();
    expect(maps[1].removed).toBe(1);
    expect(maps).toHaveLength(3);
    expect(maps[2].options.accessToken).toBe("pk.config");

    const noToken = setup({
      initialStyle: makeStyle({ "maputnik:renderer": "mapboxgl" }),
    });
    await noToken.ctx.map.attach(document.createElement("div"));
    expect(noToken.maps).toHaveLength(0);
    expect(noToken.loader).not.toHaveBeenCalled();
    expect(noToken.ctx.map.error).toBe(MAPBOX_ACCESS_TOKEN_REQUIRED_ERROR);
  });

  it("controlLocale 合并进 Mapbox v3 与 1.13 的 locale 选项且显式配置优先", async () => {
    const controlLocale = () => ({
      "NavigationControl.ZoomIn": "放大",
      "NavigationControl.ZoomOut": "缩小",
      "Map.Title": "地图",
      "Zoom:": "缩放：",
    });
    const v3 = setup({
      config: {
        controlLocale,
        mapboxMapOptions: { locale: { "NavigationControl.ZoomIn": "自定义", "Map.Title": "自定义地图" } },
      },
    });
    await v3.ctx.map.attach(document.createElement("div"));
    expect(v3.maps[0].options.locale).toEqual({
      "NavigationControl.ZoomIn": "自定义",
      "NavigationControl.ZoomOut": "缩小",
      "Map.Title": "自定义地图",
      "Zoom:": "缩放：",
    });
    expect(v3.maps[0].canvasAttrs["aria-label"]).toBe("自定义地图");

    const legacy = setup({
      initialStyle: makeStyle({
        "maputnik:renderer": "mapboxgl",
        "maputnik:renderer_version": "1.13",
      }),
      config: { controlLocale },
    });
    await legacy.ctx.map.attach(document.createElement("div"));
    expect(legacy.maps[0].options.locale).toEqual({
      "NavigationControl.ZoomIn": "放大",
      "NavigationControl.ZoomOut": "缩小",
      "Map.Title": "地图",
      "Zoom:": "缩放：",
    });
    expect(legacy.maps[0].canvasAttrs["aria-label"]).toBe("地图");
  });

  it("导航/缩放控件、调试选项、事件与查询均经过 ctx.map", async () => {
    const { ctx, maps } = setup();
    await ctx.map.attach(document.createElement("div"));
    const map = maps[0];

    ctx.map.addNavigationControl("top-right");
    expect(map.controls).toHaveLength(2);
    const zoomControl = map.controls[0][1];
    expect(zoomControl.constructor.name).toBe("ZoomControl");
    expect(zoomControl.onAdd(map).className).toBe("mapboxgl-ctrl mapboxgl-ctrl-group mapboxgl-ctrl-zoom");
    expect(zoomControl.onAdd(map).getAttribute("data-wd-key")).toBe("mapboxgl:ctrl-zoom");
    expect(map.controls[1][1]).toBeInstanceOf(FakeMapboxNavigationControl);
    expect((map.controls[1][1] as FakeMapboxNavigationControl).options).toEqual({ visualizePitch: true });
    expect(map.controls[1][2]).toBe("top-right");

    ctx.map.removeNavigationControl();
    expect(map.controls.filter(item => item[0] === "remove")).toHaveLength(2);

    ctx.map.setDebugOptions({
      showTileBoundaries: true,
      showCollisionBoxes: true,
      showOverdrawInspector: true,
      maxZoom: 16,
    });
    expect(map.showTileBoundaries).toBe(true);
    expect(map.showCollisionBoxes).toBe(true);
    expect(map.showOverdrawInspector).toBe(true);
    expect(map.maxZoom).toBe(16);
    ctx.map.setDebugOptions({ maxZoom: undefined });
    expect(map.maxZoom).toBe(22);

    map.features = [{
      id: 7,
      source: "places",
      sourceLayer: "water",
      layer: { id: "water", source: "places", "source-layer": "water" },
      properties: { name: "珠江" },
      geometry: null,
    }];
    const clicks: any[] = [];
    const hovers: any[] = [];
    ctx.on("map/click", event => clicks.push(event));
    ctx.on("map/hover", event => hovers.push(event));
    map.emit("click", { point: { x: 10, y: 20 }, lngLat: { lng: 113.3, lat: 23.127 } });
    expect(clicks[0]).toMatchObject({
      lngLat: [113.3, 23.127],
      point: { x: 10, y: 20 },
      features: [{ id: 7, layerId: "water", source: "places", sourceLayer: "water" }],
    });
    map.emit("mousemove", { point: { x: 5, y: 6 }, lngLat: { lng: 113.4, lat: 23.2 } });
    expect(hovers.at(-1)?.features).toHaveLength(1);
    map.emit("mouseout", {});
    expect(hovers.at(-1)).toBeNull();

    map.zoom = 14;
    map.emit("zoom", {});
    expect(ctx.map.zoom).toBe(14);
    map.emit("error", { error: { message: "mapbox tile failed" } });
    expect(ctx.map.error).toBe("mapbox tile failed");
    map.emit("error", {
      error: { message: "A valid Mapbox access token is required to use Mapbox GL JS. To create an account or a new access token, visit https://account.mapbox.com/" },
    });
    expect(ctx.map.error).toBe(MAPBOX_ACCESS_TOKEN_REQUIRED_ERROR);
    ctx.map.clearError();
    expect(ctx.map.error).toBe("");

    expect(ctx.map.queryFeatures({ x: 1, y: 2 }, { layers: ["water"] })).toHaveLength(1);
    expect(map.queryCalls.at(-1)).toEqual([[1, 2], { layers: ["water"] }]);
    expect(ctx.map.project([113.3, 23.1])).toEqual({ x: 42, y: 84 });
    expect(ctx.map.unproject({ x: 1, y: 2 })).toEqual([113.5, 23.2]);

    ctx.map.addZoomControl("top-left", "Zoom:");
    expect(map.controls.at(-1)?.[2]).toBe("top-left");
    expect(ctx.map.attached).toBe(true);
  });

  it("Mapbox sourceCaches 同样参与运行时矢量图层/字段探测", async () => {
    const vectorStyle = ensureStyleValidity({
      version: 8,
      id: "mapbox-watcher-style",
      metadata: {
        "maputnik:renderer": "mapboxgl",
        "maputnik:mapbox_access_token": "pk.test",
      },
      sources: { places: { type: "vector", url: "https://example.com/tiles.json" } },
      layers: [
        { id: "bg", type: "background", paint: { "background-color": "#fff" } },
        { id: "water", type: "fill", source: "places", "source-layer": "water", paint: { "fill-color": "#00f" } },
      ],
    } as any);
    const { ctx, maps } = setup({
      initialStyle: vectorStyle,
      config: { sourceAnalysisThrottleMs: 0 },
    });
    const analyses: any[] = [];
    ctx.on("map/vectorlayers", analysis => analyses.push(analysis));
    await ctx.map.attach(document.createElement("div"));
    const map = maps[0];
    map.style = { sourceCaches: { places: { _source: { vectorLayerIds: ["water", "road"] } } } };
    map.sourceFeatures.set("places:water", [{ properties: { class: "lake", name: "湖" } }]);
    map.sourceFeatures.set("places:road", [{ properties: { kind: "primary" } }]);

    map.emit("data", { dataType: "source", tile: {} });
    expect(analyses).toHaveLength(1);
    expect(analyses[0]).toEqual({
      sources: { places: ["water", "road"] },
      fields: {
        places: {
          water: ["class", "name"],
          road: ["kind"],
        },
      },
    });
    expect(ctx.map.querySourceFeatures("places", { sourceLayer: "water" })).toHaveLength(1);
  });

  it("metadata 切换渲染器时在 Mapbox / MapLibre 之间重新挂载并释放旧实例", async () => {
    const { ctx, maps, libremaps } = setup({
      initialStyle: makeStyle({
        "maputnik:renderer": "mapboxgl",
        "maputnik:mapbox_access_token": "pk.test",
      }),
    });
    const container = document.createElement("div");
    await ctx.map.attach(container);
    expect(ctx.map.renderer).toBe("mapboxgl");
    expect(maps).toHaveLength(1);

    ctx.style.setStyleMetadataProperty("maputnik:renderer", "mlgljs");
    await sleep();
    expect(maps[0].removed).toBe(1);
    expect(libremaps).toHaveLength(1);
    expect(ctx.map.renderer).toBe("mlgljs");
    expect(ctx.map.attached).toBe(true);

    ctx.style.setStyleMetadataProperty("maputnik:renderer", "mapboxgl");
    await sleep();
    expect(libremaps[0].removed).toBe(1);
    expect(maps).toHaveLength(2);
    expect(ctx.map.renderer).toBe("mapboxgl");
    expect(maps[1].options.container).toBe(container);

    ctx.map.detach();
    expect(maps[1].removed).toBe(1);
    expect(ctx.map.attached).toBe(false);
    expect(ctx.map.renderer).toBeUndefined();
  });

  it("可指定 Mapbox GL JS 1.13 本地 fork 版本：无需令牌即可挂载，并按需加载/移除 fork 样式", async () => {
    const container = document.createElement("div");
    const { ctx, maps, loader, loader113 } = setup({
      initialStyle: makeStyle({
        "maputnik:renderer": "mapboxgl",
        "maputnik:renderer_version": "1.13",
      }),
      config: {
        mapboxGlEngines: {
          "mapboxgl-1.13": { cssUrl: "/engines/mapbox-gl-1.13/mapbox-gl.css" },
        },
      },
    });
    await ctx.map.attach(container);
    expect(loader).not.toHaveBeenCalled();
    expect(loader113).toHaveBeenCalledTimes(1);
    expect(maps).toHaveLength(1);
    expect(ctx.map.attached).toBe(true);
    expect(ctx.map.renderer).toBe("mapboxgl");
    expect(ctx.map.engine?.id).toBe("mapboxgl-1.13");
    expect(ctx.map.engine?.version).toBe("1.13");
    expect(ctx.map.error).toBe("");
    expect(maps[0].options.accessToken).toBeUndefined();
    expect(document.head.querySelector("link[data-maputnik-engine='mapboxgl-1.13']")?.getAttribute("href"))
      .toContain("/engines/mapbox-gl-1.13/mapbox-gl.css");

    // 切换到 npm Mapbox GL JS 3：无令牌时降级提示并移除 fork 样式，填写令牌后挂载
    ctx.style.setStyleMetadataProperty("maputnik:renderer_version", "3");
    await sleep();
    expect(maps[0].removed).toBe(1);
    expect(ctx.map.error).toBe(MAPBOX_ACCESS_TOKEN_REQUIRED_ERROR);
    expect(document.head.querySelector("link[data-maputnik-engine='mapboxgl-1.13']")).toBeNull();
    ctx.style.setStyleMetadataProperty("maputnik:mapbox_access_token", "pk.v3");
    await sleep();
    expect(loader).toHaveBeenCalledTimes(1);
    expect(maps).toHaveLength(2);
    expect(ctx.map.engine?.id).toBe("mapboxgl");
    expect(maps[1].options.accessToken).toBe("pk.v3");

    // 再切回 1.13；卸载后 fork 样式被清理
    ctx.style.setStyleMetadataProperty("maputnik:renderer_version", "1.13");
    await sleep();
    expect(loader113).toHaveBeenCalledTimes(2);
    expect(maps).toHaveLength(3);
    expect(ctx.map.engine?.id).toBe("mapboxgl-1.13");
    expect(document.head.querySelector("link[data-maputnik-engine='mapboxgl-1.13']")).not.toBeNull();
    ctx.map.detach();
    expect(document.head.querySelector("link[data-maputnik-engine='mapboxgl-1.13']")).toBeNull();
  });

  it("缺少令牌的 v3 切换到 1.13 fork 后自动恢复挂载；配置默认版本也可指定 1.13", async () => {
    const { ctx, maps, loader, loader113 } = setup({
      initialStyle: makeStyle({ "maputnik:renderer": "mapboxgl" }),
    });
    const container = document.createElement("div");
    await ctx.map.attach(container);
    expect(ctx.map.error).toBe(MAPBOX_ACCESS_TOKEN_REQUIRED_ERROR);
    expect(maps).toHaveLength(0);

    ctx.style.setStyleMetadataProperty("maputnik:renderer_version", "1.13");
    await sleep();
    expect(loader).not.toHaveBeenCalled();
    expect(loader113).toHaveBeenCalledTimes(1);
    expect(maps).toHaveLength(1);
    expect(ctx.map.error).toBe("");
    expect(ctx.map.engine?.id).toBe("mapboxgl-1.13");

    // MapService 配置 rendererVersion 作为 metadata 缺省版本
    const configured = setup({
      initialStyle: makeStyle({ "maputnik:renderer": "mapboxgl" }),
      config: { rendererVersion: "1.13.2" },
    });
    await configured.ctx.map.attach(document.createElement("div"));
    expect(configured.loader).not.toHaveBeenCalled();
    expect(configured.loader113).toHaveBeenCalledTimes(1);
    expect(configured.ctx.map.engine?.id).toBe("mapboxgl-1.13");
    expect(configured.ctx.map.attached).toBe(true);
  });

  it("1.13 fork 加载失败时记录错误，切回 v3 可自动恢复", async () => {
    const { ctx, maps, loader, loader113 } = setup({
      initialStyle: makeStyle({
        "maputnik:renderer": "mapboxgl",
        "maputnik:renderer_version": "1.13",
      }),
      loader113: async () => { throw new Error("fork asset missing"); },
    });
    await ctx.map.attach(document.createElement("div"));
    expect(ctx.map.attached).toBe(false);
    expect(ctx.map.error).toBe("fork asset missing");

    ctx.style.setStyleMetadataProperty("maputnik:renderer_version", "3");
    ctx.style.setStyleMetadataProperty("maputnik:mapbox_access_token", "pk.recover");
    await sleep();
    expect(loader113).toHaveBeenCalledTimes(1);
    expect(loader).toHaveBeenCalledTimes(1);
    expect(maps).toHaveLength(1);
    expect(ctx.map.error).toBe("");
    expect(ctx.map.attached).toBe(true);
  });

  it("可指定 Mapbox GL JS 1.13 WebGL2 fork：默认透传 useWebGL2、无需令牌、按引擎挂载/切换 CSS", async () => {
    const { ctx, maps, loader, loader113, loaderWebgl2 } = setup({
      initialStyle: makeStyle({
        "maputnik:renderer": "mapboxgl",
        "maputnik:renderer_version": "1.13-webgl2",
      }),
      config: {
        mapboxGlEngines: {
          "mapboxgl-1.13": { cssUrl: "/engines/mapbox-gl-1.13/mapbox-gl.css" },
          "mapboxgl-1.13-webgl2": { cssUrl: "/engines/mapbox-gl-1.13-webgl2/mapbox-gl.css" },
        },
      },
    });
    await ctx.map.attach(document.createElement("div"));
    expect(loader).not.toHaveBeenCalled();
    expect(loader113).not.toHaveBeenCalled();
    expect(loaderWebgl2).toHaveBeenCalledTimes(1);
    expect(maps).toHaveLength(1);
    expect(ctx.map.attached).toBe(true);
    expect(ctx.map.engine?.id).toBe("mapboxgl-1.13-webgl2");
    expect(ctx.map.engine?.version).toBe("1.13-webgl2");
    expect(ctx.map.error).toBe("");
    expect(maps[0].options.useWebGL2).toBe(true);
    expect(maps[0].options.accessToken).toBeUndefined();
    expect(document.head.querySelector("link[data-maputnik-engine='mapboxgl-1.13-webgl2']")?.getAttribute("href"))
      .toContain("/engines/mapbox-gl-1.13-webgl2/mapbox-gl.css");
    expect(document.head.querySelector("link[data-maputnik-engine='mapboxgl-1.13']")).toBeNull();

    // 切回默认优化 fork：不再带 useWebGL2，CSS 按引擎切换
    ctx.style.setStyleMetadataProperty("maputnik:renderer_version", "1.13");
    await sleep();
    expect(loader113).toHaveBeenCalledTimes(1);
    expect(maps).toHaveLength(2);
    expect(maps[1].options.useWebGL2).toBeUndefined();
    expect(ctx.map.engine?.id).toBe("mapboxgl-1.13");
    expect(document.head.querySelector("link[data-maputnik-engine='mapboxgl-1.13']")?.getAttribute("href"))
      .toContain("/engines/mapbox-gl-1.13/mapbox-gl.css");
    expect(document.head.querySelector("link[data-maputnik-engine='mapboxgl-1.13-webgl2']")).toBeNull();

    // 配置 rendererVersion 也可默认指定 WebGL2 fork，并支持自定义 mapOptions 覆盖/扩展
    const configured = setup({
      initialStyle: makeStyle({ "maputnik:renderer": "mapboxgl" }),
      config: {
        rendererVersion: "1.13-webgl2",
        mapboxGlEngines: {
          "mapboxgl-1.13-webgl2": { mapOptions: { useWebGL2: false, customOption: true } },
        },
      },
    });
    await configured.ctx.map.attach(document.createElement("div"));
    expect(configured.loader).not.toHaveBeenCalled();
    expect(configured.loaderWebgl2).toHaveBeenCalledTimes(1);
    expect(configured.ctx.map.engine?.id).toBe("mapboxgl-1.13-webgl2");
    expect(configured.maps[0].options.useWebGL2).toBe(false);
    expect(configured.maps[0].options.customOption).toBe(true);

    ctx.map.detach();
    expect(document.head.querySelector("link[data-maputnik-engine='mapboxgl-1.13']")).toBeNull();
  });

  it("loadMapboxGlScript 按 URL 缓存并串行加载不同构建、失败清理缓存可重试", async () => {
    const win = window as any;
    const previous = win.mapboxgl;
    const originalAppend = document.head.appendChild;
    const appended: HTMLScriptElement[] = [];
    let failNext = false;
    document.head.appendChild = ((node: any) => {
      if (node?.tagName === "SCRIPT") {
        appended.push(node);
        queueMicrotask(() => {
          if (failNext) {
            failNext = false;
            node.onerror?.(new Event("error"));
            return;
          }
          const runtime = {
            version: "1.13.3",
            Map: class extends FakeMapboxMap {} as unknown as MapboxGlRuntime["Map"],
            NavigationControl: FakeMapboxNavigationControl,
          };
          win.mapboxgl = runtime;
          node.onload?.(new Event("load"));
        });
        return node;
      }
      return originalAppend.call(document.head, node);
    }) as typeof document.head.appendChild;
    try {
      win.mapboxgl = { version: "3.0.0" };
      const runtimeA = await loadMapboxGl113FromScript("http://example.test/engine-a/mapbox-gl.js");
      const runtimeACached = await loadMapboxGl113FromScript("http://example.test/engine-a/mapbox-gl.js");
      expect(runtimeACached).toBe(runtimeA);
      expect(appended).toHaveLength(1);
      expect(appended[0].dataset.maputnikEngine).toBe("mapboxgl-1.13");

      const runtimeB = await loadMapboxGlScript(
        "http://example.test/engine-b/mapbox-gl.js",
        "mapboxgl-1.13-webgl2",
      );
      expect(appended).toHaveLength(2);
      expect(appended[1].dataset.maputnikEngine).toBe("mapboxgl-1.13-webgl2");
      expect(runtimeB.Map).not.toBe(runtimeA.Map);

      failNext = true;
      await expect(loadMapboxGl113FromScript("http://example.test/missing-mapbox-gl.js"))
        .rejects.toThrow("Failed to load Mapbox GL JS 1.13");
      expect(appended).toHaveLength(3);
      const retried = await loadMapboxGl113FromScript("http://example.test/missing-mapbox-gl.js");
      expect(appended).toHaveLength(4);
      expect(retried.version).toBe("1.13.3");
    } finally {
      document.head.appendChild = originalAppend;
      win.mapboxgl = previous;
    }
  });

  it("Mapbox 样式变化调用 setStyle；加载器失败或加载期间 detach 时记录错误且不泄漏", async () => {
    const { ctx, maps } = setup();
    await ctx.map.attach(document.createElement("div"));
    const map = maps[0];
    ctx.style.changeLayerProperty(0, "paint", "background-color", "#123456");
    expect((map.styleCalls.at(-1) as any).layers[0].paint["background-color"]).toBe("#123456");

    let rejectLoader!: (error: Error) => void;
    const failing = setup({ loader: () => new Promise((_, reject) => { rejectLoader = reject; }) });
    const attachFail = failing.ctx.map.attach(document.createElement("div"));
    rejectLoader(new Error("mapbox init failed"));
    await attachFail;
    expect(failing.ctx.map.attached).toBe(false);
    expect(failing.ctx.map.error).toBe("mapbox init failed");

    let resolveLoader!: (runtime: MapboxGlRuntime) => void;
    const stale = setup({ loader: () => new Promise(resolve => { resolveLoader = resolve; }) });
    const attachStale = stale.ctx.map.attach(document.createElement("div"));
    stale.ctx.map.detach();
    resolveLoader({
      Map: FakeMapboxMap as unknown as MapboxGlRuntime["Map"],
      NavigationControl: FakeMapboxNavigationControl,
    });
    await attachStale;
    expect(stale.maps).toHaveLength(0);
    expect(stale.ctx.map.attached).toBe(false);
  });
});
describe("Mapbox GL PMTiles 源适配", () => {
  function pmtilesStyle(metadata: Record<string, any>): StyleSpecificationWithId {
    return ensureStyleValidity({
      version: 8,
      id: "mapbox-pmtiles-style",
      center: [11.25, 43.77],
      zoom: 1,
      metadata: { ...metadata },
      sources: {
        firenze: {
          type: "vector",
          url: "pmtiles://https://pmtiles.io/protomaps(vector)ODbL_firenze.pmtiles",
        },
      },
      layers: [
        { id: "bg", type: "background", paint: { "background-color": "#fff" } },
        { id: "earth", type: "fill", source: "firenze", "source-layer": "earth", paint: { "fill-color": "#ccc" } },
      ],
    } as any);
  }

  it("Mapbox v3 挂载时把 pmtiles:// 源改写为原始 .pmtiles 地址，不安装 1.13 源包装", async () => {
    const { ctx, maps, runtimes } = setup({
      initialStyle: pmtilesStyle({
        "maputnik:renderer": "mapboxgl",
        "maputnik:mapbox_access_token": "pk.test",
      }),
    });
    await ctx.map.attach(document.createElement("div"));
    expect(maps).toHaveLength(1);
    expect((maps[0].options.style as any).sources.firenze.url).toBe(
      "https://pmtiles.io/protomaps(vector)ODbL_firenze.pmtiles",
    );
    const baseVectorSource = (runtimes[0].Style as any).getSourceType("vector");
    expect(baseVectorSource.name).toBe("BaseVectorTileSource");
    ctx.map.detach();
  });

  it("Mapbox 1.13 fork 挂载时改写源并注册 PMTiles vector 源封装", async () => {
    const { ctx, maps, runtimes } = setup({
      initialStyle: pmtilesStyle({
        "maputnik:renderer": "mapboxgl",
        "maputnik:renderer_version": "1.13",
      }),
    });
    await ctx.map.attach(document.createElement("div"));
    expect(maps).toHaveLength(1);
    expect((maps[0].options.style as any).sources.firenze.url).toBe(
      "https://pmtiles.io/protomaps(vector)ODbL_firenze.pmtiles",
    );
    const wrappedVectorSource = (runtimes[0].Style as any).getSourceType("vector");
    expect(wrappedVectorSource.name).toBe("PmtilesVectorTileSource");
    ctx.map.detach();
  });

  it("Mapbox 1.13-webgl2 fork 同样改写源并注册 PMTiles vector 源封装", async () => {
    const { ctx, maps, runtimes } = setup({
      initialStyle: pmtilesStyle({
        "maputnik:renderer": "mapboxgl",
        "maputnik:renderer_version": "1.13-webgl2",
      }),
    });
    await ctx.map.attach(document.createElement("div"));
    expect(maps).toHaveLength(1);
    expect((maps[0].options.style as any).sources.firenze.url).toBe(
      "https://pmtiles.io/protomaps(vector)ODbL_firenze.pmtiles",
    );
    const wrappedVectorSource = (runtimes[0].Style as any).getSourceType("vector");
    expect(wrappedVectorSource.name).toBe("PmtilesVectorTileSource");
    ctx.map.detach();
  });
});

describe("Mapbox GL projection 样式兼容", () => {
  function projectionStyle(projection: Record<string, unknown>, metadata: Record<string, any>): StyleSpecificationWithId {
    return ensureStyleValidity({
      ...makeStyle(metadata),
      projection,
    } as any);
  }

  it("v3 挂载时把 MapLibre { type } 转为 Mapbox { name }，不修改原样式", async () => {
    const original = {
      "maputnik:renderer": "mapboxgl",
      "maputnik:mapbox_access_token": "pk.test",
    };
    const { ctx, maps } = setup({
      initialStyle: projectionStyle({ type: "globe" }, original),
    });
    await ctx.map.attach(document.createElement("div"));
    expect(maps).toHaveLength(1);
    expect((maps[0].options.style as any).projection).toEqual({ name: "globe" });
    expect((ctx.style.style as any).projection).toEqual({ type: "globe" });
    ctx.map.detach();
  });

  it("v3 刷新样式时同样转换 projection，不支持的类型会省略 projection 而不是传给 Mapbox", async () => {
    const { ctx, maps } = setup();
    await ctx.map.attach(document.createElement("div"));
    expect(maps).toHaveLength(1);
    ctx.style.setStyleSectionProperty("projection", "type", "mercator");
    await sleep();
    expect((maps[0].styleCalls.at(-1) as any).projection).toEqual({ name: "mercator" });
    ctx.style.setStyleSectionProperty("projection", "type", "vertical-perspective");
    await sleep();
    expect((maps[0].styleCalls.at(-1) as any).projection).toBeUndefined();
    expect((maps[0].styleCalls.at(-1) as any).layers).toHaveLength(2);
    ctx.map.detach();
  });

  it("vertical-perspective 与 1.13 fork 不会收到 projection 根属性", async () => {
    const v3 = setup({
      initialStyle: projectionStyle({ type: "vertical-perspective" }, {
        "maputnik:renderer": "mapboxgl",
        "maputnik:mapbox_access_token": "pk.test",
      }),
    });
    await v3.ctx.map.attach(document.createElement("div"));
    expect((v3.maps[0].options.style as any).projection).toBeUndefined();
    v3.ctx.map.detach();

    const legacy = setup({
      initialStyle: projectionStyle({ type: "globe" }, {
        "maputnik:renderer": "mapboxgl",
        "maputnik:renderer_version": "1.13",
      }),
    });
    await legacy.ctx.map.attach(document.createElement("div"));
    expect((legacy.maps[0].options.style as any).projection).toBeUndefined();
    expect((legacy.maps[0].options.style as any).layers).toHaveLength(2);
    legacy.ctx.map.detach();
  });
});
