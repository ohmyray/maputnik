// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { Context } from "cordis";
import { SpecService, StyleService } from "@maputnik/cordis";
import { ensureStyleValidity } from "@maputnik/core";
import type { StyleSpecificationWithId } from "@maputnik/core";
import {
  MapService,
  OpenLayersBackend,
  rendererFromStyle,
} from "./index";
import type {
  OpenLayersBackendLike,
  OpenLayersCallbacks,
} from "./index";

function makeStyle(renderer?: "mlgljs" | "ol"): StyleSpecificationWithId {
  return ensureStyleValidity({
    version: 8,
    id: "ol-test-style",
    center: [113.3, 23.127],
    zoom: 11,
    metadata: renderer ? { "maputnik:renderer": renderer } : undefined,
    sources: {},
    layers: [{ id: "bg", type: "background", paint: { "background-color": "#fff" } }],
  } as any);
}

class FakeOlBackend implements OpenLayersBackendLike {
  callbacks: OpenLayersCallbacks;
  attached: { container: HTMLElement; style: any; options: any } | null = null;
  detached = 0;
  styles: any[] = [];
  cameraCalls: Array<[string, any?, any?, any?]> = [];
  debugToolbox: boolean[] = [];
  queryResult: any[] = [];
  queryCalls: Array<[any, any?]> = [];
  projectResult: { x: number; y: number } | null = { x: 10, y: 20 };
  unprojectResult: [number, number] | null = [113.5, 23.2];
  constructor(callbacks: OpenLayersCallbacks) {
    this.callbacks = callbacks;
  }
  attach(container: HTMLElement, style: any, options: any) {
    this.attached = { container, style, options };
    this.callbacks.onReady();
    this.callbacks.onViewChange({
      zoom: options.zoom,
      center: options.center,
      bearing: 12,
      pitch: 0,
      bounds: [[113, 23], [114, 24]],
    });
  }
  detach() { this.detached++; }
  setStyle(style: any) { this.styles.push(style); }
  setDebugToolbox(enabled: boolean) { this.debugToolbox.push(enabled); }
  flyTo(options: any) { this.cameraCalls.push(["flyTo", options]); }
  easeTo(options: any) { this.cameraCalls.push(["easeTo", options]); }
  jumpTo(options: any) { this.cameraCalls.push(["jumpTo", options]); }
  fitBounds(bounds: any, options?: any) { this.cameraCalls.push(["fitBounds", bounds, options]); }
  zoomIn(options?: any) { this.cameraCalls.push(["zoomIn", options]); }
  zoomOut(options?: any) { this.cameraCalls.push(["zoomOut", options]); }
  setZoom(zoom: number) { this.cameraCalls.push(["setZoom", zoom]); }
  setCenter(center: any) { this.cameraCalls.push(["setCenter", center]); }
  setBearing(bearing: number) { this.cameraCalls.push(["setBearing", bearing]); }
  setPitch(pitch: number) { this.cameraCalls.push(["setPitch", pitch]); }
  resetNorth(options?: any) { this.cameraCalls.push(["resetNorth", options]); }
  stop() { this.cameraCalls.push(["stop"]); }
  resize() { this.cameraCalls.push(["resize"]); }
  addZoomControl(position: string, label?: string) { this.cameraCalls.push(["addZoomControl", position, label]); }
  removeZoomControl() { this.cameraCalls.push(["removeZoomControl"]); }
  addNavigationControl(position: string, options?: any, zoomLabel?: string) { this.cameraCalls.push(["addNavigationControl", position, options, zoomLabel]); }
  removeNavigationControl() { this.cameraCalls.push(["removeNavigationControl"]); }
  queryFeatures(geometry?: any, options?: any) {
    this.queryCalls.push([geometry, options]);
    return this.queryResult;
  }
  project() { return this.projectResult; }
  unproject() { return this.unprojectResult; }
}

class FakeMapLibre {
  listeners = new Map<string, Array<(event: any) => void>>();
  styles: any[] = [];
  controls: any[] = [];
  removed = 0;
  constructor(public options: any) {}
  on(type: string, fn: (event: any) => void) {
    const list = this.listeners.get(type) ?? [];
    list.push(fn);
    this.listeners.set(type, list);
  }
  emit(type: string, event: any = {}) {
    for (const fn of this.listeners.get(type) ?? []) fn(event);
  }
  remove() { this.removed++; }
  setStyle(style: any) { this.styles.push(style); }
  getCenter() { return { lng: 113.3, lat: 23.127 }; }
  getZoom() { return 12; }
  getBearing() { return 0; }
  getPitch() { return 0; }
  getBounds() { return { toArray: () => [[113, 23], [114, 24]] }; }
  addControl(control: any, position: any) { this.controls.push([control, position]); }
  removeControl(control: any) { this.controls = this.controls.filter(item => item[0] !== control); }
  setMaxZoom() {}
  queryRenderedFeatures() { return []; }
  project() { return { x: 1, y: 2 }; }
  unproject() { return { lng: 113.3, lat: 23.127 }; }
  flyTo() {}
  easeTo() {}
  jumpTo() {}
  fitBounds() {}
  zoomIn() {}
  zoomOut() {}
  setZoom() {}
  setCenter() {}
  setBearing() {}
  setPitch() {}
  resetNorth() {}
  stop() {}
  resize() {}
}

function setup(style = makeStyle("ol"), config: Record<string, any> = {}) {
  const backends: FakeOlBackend[] = [];
  const maps: FakeMapLibre[] = [];
  const ctx = new Context();
  ctx.plugin(SpecService);
  ctx.plugin(StyleService, { initialStyle: style });
  ctx.plugin(MapService, {
    createMap: (options: any) => {
      const map = new FakeMapLibre(options);
      maps.push(map);
      return map as any;
    },
    createOpenLayersBackend: (callbacks: OpenLayersCallbacks) => {
      const backend = new FakeOlBackend(callbacks);
      backends.push(backend);
      return backend;
    },
    ...config,
  });
  return { ctx, backends, maps };
}

describe("rendererFromStyle", () => {
  it("识别 metadata maputnik:renderer，缺省或未知值回退 mlgljs", () => {
    expect(rendererFromStyle(makeStyle("ol"))).toBe("ol");
    expect(rendererFromStyle(makeStyle("mlgljs"))).toBe("mlgljs");
    expect(rendererFromStyle(makeStyle())).toBe("mlgljs");
    expect(rendererFromStyle({ ...makeStyle(), metadata: { "maputnik:renderer": "unknown" } } as any)).toBe("mlgljs");
  });
});

describe("MapService OpenLayers 后端", () => {
  it("metadata 为 ol 时只挂载 OpenLayers 后端，不创建 MapLibre，并同步 ready / view", async () => {
    const { ctx, backends, maps } = setup();
    const container = document.createElement("div");
    await ctx.map.attach(container);
    expect(maps).toHaveLength(0);
    expect(backends).toHaveLength(1);
    expect(ctx.map.attached).toBe(true);
    expect(ctx.map.renderer).toBe("ol");
    expect(ctx.map.ready).toBe(true);
    expect(backends[0].attached?.container).toBe(container);
    expect(backends[0].attached?.style.id).toBe("ol-test-style");
    expect(backends[0].attached?.options).toMatchObject({ center: [113.3, 23.127], zoom: 11, debugToolbox: false });
    expect(ctx.map.zoom).toBe(11);
    expect(ctx.map.center).toEqual([113.3, 23.127]);
    expect(ctx.map.bearing).toBe(12);
    expect(ctx.map.bounds).toEqual([[113, 23], [114, 24]]);
  });

  it("OpenLayers 事件、查询、投影与调试选项全部经过 MapService", async () => {
    const { ctx, backends } = setup();
    const clicks: any[] = [];
    const hovers: any[] = [];
    const errors: string[] = [];
    ctx.on("map/click", event => clicks.push(event));
    ctx.on("map/hover", event => hovers.push(event));
    ctx.on("map/error", message => errors.push(message));
    await ctx.map.attach(document.createElement("div"));
    const backend = backends[0];
    backend.queryResult = [{ layerId: "water", source: "demo", properties: {}, geometry: null }];

    backend.callbacks.onFeatureEvent("click", [113.3, 23.1], { x: 5, y: 6 });
    expect(backend.queryCalls[0][0]).toEqual({ x: 5, y: 6 });
    expect(clicks[0]).toMatchObject({ lngLat: [113.3, 23.1], point: { x: 5, y: 6 } });
    expect(clicks[0].features).toHaveLength(1);

    backend.callbacks.onPointerMove({ lngLat: [113.4, 23.2], point: { x: 7, y: 8 } });
    backend.callbacks.onPointerMove(null);
    expect(hovers[0].lngLat).toEqual([113.4, 23.2]);
    expect(hovers[1]).toBeNull();

    ctx.map.setDebugOptions({ debugToolbox: true });
    expect(backend.debugToolbox.at(-1)).toBe(true);
    expect(ctx.map.debug.debugToolbox).toBe(true);

    ctx.map.setZoom(14).setCenter([114, 24]).setBearing(30).setPitch(45);
    ctx.map.flyTo({ center: [113, 23], zoom: 10 });
    ctx.map.easeTo({ center: [113, 23], zoom: 10 });
    ctx.map.fitBounds([[113, 23], [114, 24]], { padding: 10 });
    ctx.map.zoomIn({ duration: 100 });
    ctx.map.zoomOut();
    ctx.map.resetNorth();
    ctx.map.stopAnimation();
    ctx.map.resize();
    expect(backend.cameraCalls.map(call => call[0])).toEqual([
      "setZoom", "setCenter", "setBearing", "setPitch",
      "flyTo", "easeTo", "fitBounds", "zoomIn", "zoomOut", "resetNorth", "stop", "resize",
    ]);

    ctx.map.addControl({} as any);
    ctx.map.addZoomControl();
    ctx.map.addNavigationControl();
    expect(backend.cameraCalls.map(call => call[0])).toContain("addZoomControl");
    expect(backend.cameraCalls.map(call => call[0])).toContain("addNavigationControl");

    expect(ctx.map.project([113.3, 23.1])).toEqual({ x: 10, y: 20 });
    expect(ctx.map.unproject({ x: 1, y: 2 })).toEqual([113.5, 23.2]);
    backend.queryResult = [{ layerId: "water", source: "demo", properties: {}, geometry: null }];
    expect(ctx.map.queryFeatures({ x: 1, y: 2 }, { layers: ["water"] })).toHaveLength(1);
    expect(backend.queryCalls.at(-1)).toEqual([{ x: 1, y: 2 }, { layers: ["water"] }]);

    backend.callbacks.onError(new Error("style failed"));
    expect(ctx.map.error).toBe("style failed");
    expect(errors).toEqual(["style failed"]);
    ctx.map.clearError();
    expect(ctx.map.error).toBe("");
  });

  it("样式变化时调用 OL setStyle；metadata 切换渲染器时自动重新挂载对应后端", async () => {
    const { ctx, backends, maps } = setup(makeStyle("mlgljs"));
    const container = document.createElement("div");
    await ctx.map.attach(container);
    expect(maps).toHaveLength(1);
    expect(ctx.map.renderer).toBe("mlgljs");
    const mlMap = maps[0];

    ctx.style.setStyleProperty("metadata", { "maputnik:renderer": "ol" });
    await Promise.resolve();
    expect(backends).toHaveLength(1);
    expect(ctx.map.renderer).toBe("ol");
    expect(mlMap.removed).toBe(1);
    expect(ctx.map.attached).toBe(true);
    expect(backends[0].attached?.container).toBe(container);

    ctx.style.setStyleProperty("metadata", { "maputnik:renderer": "mlgljs" });
    await Promise.resolve();
    expect(backends[0].detached).toBe(1);
    expect(maps).toHaveLength(2);
    expect(ctx.map.renderer).toBe("mlgljs");
    expect(mlMap.styles).toHaveLength(0);

    ctx.style.changeLayerProperty(0, "paint", "background-color", "#000000");
    expect(maps[1].styles.at(-1).layers[0].paint["background-color"]).toBe("#000000");

    ctx.style.setStyleProperty("metadata", { "maputnik:renderer": "ol" });
    await Promise.resolve();
    const secondOl = backends[1];
    ctx.style.changeLayerProperty(0, "paint", "background-color", "#222222");
    expect(secondOl.styles.at(-1).layers[0].paint["background-color"]).toBe("#222222");
    ctx.map.detach();
    expect(secondOl.detached).toBe(1);
    expect(ctx.map.attached).toBe(false);
  });

  it("controlLocale 传给 OpenLayers 后端，导航控件同步缩放文本标签", async () => {
    const labels = { "NavigationControl.ZoomIn": "放大", "Zoom:": "缩放：" };
    const { ctx, backends } = setup(makeStyle("ol"), { controlLocale: () => labels });
    await ctx.map.attach(document.createElement("div"));
    expect(backends[0].attached?.options.locale).toEqual(labels);
    ctx.map.addNavigationControl("top-right", undefined, "缩放：");
    expect(backends[0].cameraCalls.at(-1)).toEqual(["addNavigationControl", "top-right", undefined, "缩放："]);
  });

  it("OpenLayers 后端工厂抛错时进入错误状态并清理容器", async () => {
    const { ctx } = setup(makeStyle("ol"), {
      createOpenLayersBackend: () => ({
        attach: () => Promise.reject(new Error("ol init failed")),
      }),
    });
    await ctx.map.attach(document.createElement("div"));
    expect(ctx.map.attached).toBe(false);
    expect(ctx.map.error).toBe("ol init failed");
  });
});

describe("OpenLayersBackend 导出", () => {
  it("默认实现可实例化并声明 ol 渲染器", () => {
    const backend = new OpenLayersBackend({
      onReady: vi.fn(),
      onViewChange: vi.fn(),
      onError: vi.fn(),
      onFeatureEvent: vi.fn(),
      onPointerMove: vi.fn(),
    });
    expect(backend.renderer).toBe("ol");
    expect(backend.attached).toBe(false);
    expect(backend.project([113, 23])).toBeNull();
    expect(backend.unproject({ x: 0, y: 0 })).toBeNull();
    expect(backend.queryFeatures({ x: 0, y: 0 })).toEqual([]);
  });
});
