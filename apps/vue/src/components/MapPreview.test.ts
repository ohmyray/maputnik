// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { nextTick } from "vue";
import { Context } from "cordis";
import { SpecService, StyleService } from "@maputnik/cordis";
import { MapService } from "@maputnik/map";
import { vueCordisPlugin } from "@maputnik/vue-ui";
import MapPreview from "./MapPreview.vue";
import { createDemoStyle } from "../demo-style";

class FakeMap {
  readonly options: any;
  readonly listeners = new Map<string, Array<(event: any) => void>>();
  readonly styleCalls: any[] = [];
  readonly controls: Array<[any, any]> = [];
  readonly cameraCalls: Array<[string, any]> = [];
  features: any[] = [];
  beforeQueryFeatures: (() => void) | undefined;
  projectResult: { x: number; y: number } | null = { x: 0, y: 0 };
  removed = 0;
  zoom: number;
  center: { lng: number; lat: number };
  bearing = 0;
  pitch = 0;

  constructor(options: any) {
    this.options = options;
    this.zoom = typeof options.zoom === "number" ? options.zoom : 0;
    const center = options.center as [number, number];
    this.center = { lng: center[0], lat: center[1] };
  }

  on(type: string, listener: (event: any) => void) {
    const list = this.listeners.get(type) ?? [];
    list.push(listener);
    this.listeners.set(type, list);
  }

  emit(type: string, event: any = {}) {
    for (const listener of this.listeners.get(type) ?? []) listener(event);
  }

  remove() {
    this.removed++;
  }

  setStyle(style: any) {
    this.styleCalls.push(style);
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
    return { toArray: () => [[113.2, 23.1], [113.4, 23.2]] };
  }

  queryRenderedFeatures() {
    return this.features;
  }

  addControl(control: any, position: any) {
    this.controls.push([control, position]);
  }

  removeControl() {}

  flyTo(options: any) {
    this.cameraCalls.push(["flyTo", options]);
  }

  fitBounds(bounds: any, options: any) {
    this.cameraCalls.push(["fitBounds", [bounds, options]]);
  }

  project() {
    return this.projectResult;
  }

  unproject() {
    return { lng: 0, lat: 0 };
  }
}

function createCtx(options: Record<string, unknown> = {}, initialStyle = createDemoStyle()) {
  const ctx = new Context();
  ctx.plugin(SpecService);
  ctx.plugin(StyleService, { initialStyle });
  let created: FakeMap | undefined;
  ctx.plugin(MapService, {
    ...options,
    createMap: (options: any) => {
      created = new FakeMap(options);
      return created as any;
    },
  });
  return { ctx, getMap: () => created! };
}

function mountPreview(ctx: Context) {
  return mount(MapPreview, {
    global: { plugins: [[vueCordisPlugin, ctx]] },
  });
}

describe("MapPreview 组件", () => {
  it("metadata 为 mapboxgl 时通过 ctx.map 挂载 Mapbox GL 并添加 Mapbox 样式控件", async () => {
    const style = createDemoStyle();
    style.metadata = { "maputnik:renderer": "mapboxgl", "maputnik:mapbox_access_token": "pk.preview" };
    const createdMaps: FakeMap[] = [];
    class FakeMapboxNavigationControl {
      constructor(public options?: any) {}
    }
    const ctx = new Context();
    ctx.plugin(SpecService);
    ctx.plugin(StyleService, { initialStyle: style });
    ctx.plugin(MapService, {
      loadMapboxGl: async () => ({
        Map: class extends FakeMap {
          constructor(options: any) {
            super(options);
            createdMaps.push(this);
          }
        } as any,
        NavigationControl: FakeMapboxNavigationControl as any,
      }),
    });
    const wrapper = mountPreview(ctx);
    await flushPromises();

    expect(ctx.map.renderer).toBe("mapboxgl");
    expect(ctx.map.attached).toBe(true);
    expect(createdMaps[0]?.options.accessToken).toBe("pk.preview");
    expect(createdMaps[0]?.controls).toHaveLength(2);
    expect(createdMaps[0]?.controls[0][0].constructor.name).toBe("ZoomControl");
    expect(createdMaps[0]?.controls[1][0]).toBeInstanceOf(FakeMapboxNavigationControl);
    expect(ctx.map.renderer).toBe("mapboxgl");

    wrapper.unmount();
    expect(createdMaps[0]?.removed).toBe(1);
    expect(ctx.map.attached).toBe(false);
  });

  it("缺少 Mapbox 令牌时展示本地化指引，填写令牌后自动挂载 Mapbox GL", async () => {
    const style = createDemoStyle();
    style.metadata = { "maputnik:renderer": "mapboxgl" };
    const createdMaps: FakeMap[] = [];
    const loader = vi.fn(async () => ({
      Map: class extends FakeMap {
        constructor(options: any) {
          super(options);
          createdMaps.push(this);
        }
      } as any,
      NavigationControl: class {
        constructor(public options?: any) {}
      } as any,
    }));
    const ctx = new Context();
    ctx.plugin(SpecService);
    ctx.plugin(StyleService, { initialStyle: style });
    ctx.plugin(MapService, { loadMapboxGl: loader });
    const wrapper = mountPreview(ctx);
    await flushPromises();

    expect(loader).not.toHaveBeenCalled();
    expect(createdMaps).toHaveLength(0);
    expect(ctx.map.attached).toBe(false);
    expect(wrapper.find(".mut-map-preview__error").text()).toContain("Mapbox GL JS 需要有效的访问令牌");

    ctx.style.setStyleMetadataProperty("maputnik:mapbox_access_token", "pk.after");
    await flushPromises();
    expect(loader).toHaveBeenCalledTimes(1);
    expect(createdMaps[0]?.options.accessToken).toBe("pk.after");
    expect(ctx.map.attached).toBe(true);
    expect(wrapper.find(".mut-map-preview__error").exists()).toBe(false);

    wrapper.unmount();
    expect(createdMaps[0]?.removed).toBe(1);
  });

  it("挂载时通过 ctx.map 创建地图并渲染 HUD 缩放，卸载时 detach 释放", async () => {
    const { ctx, getMap } = createCtx();
    const wrapper = mountPreview(ctx);
    await flushPromises();

    expect(ctx.map.attached).toBe(true);
    const map = getMap();
    expect((map.options.container as HTMLElement).classList.contains("mut-map-preview__canvas")).toBe(true);
    expect(map.options.attributionControl).toEqual({ compact: true });
    expect((map.options.style as any).layers).toHaveLength(6);
    expect(wrapper.find("[data-wd-key='map-preview-panel']").exists()).toBe(true);
    expect(wrapper.find(".mut-map-preview__zoom").text()).toBe("z 12.0");

    map.zoom = 13.5;
    map.emit("zoom", {});
    await nextTick();
    expect(wrapper.find(".mut-map-preview__zoom").text()).toBe("z 13.5");

    wrapper.unmount();
    expect(map.removed).toBe(1);
    expect(ctx.map.attached).toBe(false);
  });

  it("样式变化自动经 ctx.map 同步地图；校验错误时渲染 dirtyStyle 并显示提示", async () => {
    const { ctx, getMap } = createCtx();
    const wrapper = mountPreview(ctx);
    await flushPromises();
    const map = getMap();
    expect(map.styleCalls).toHaveLength(0);
    expect(wrapper.find(".mut-map-preview__warn").exists()).toBe(false);

    ctx.style.changeLayerProperty(0, "paint", "background-color", "#123456");
    expect(map.styleCalls).toHaveLength(1);
    expect((map.styleCalls[0] as any).layers[0].paint["background-color"]).toBe("#123456");

    // 非法属性：预览用 dirtyStyle（移除非法属性），并出现校验错误提示
    ctx.style.changeLayerProperty(1, "paint", "fill-color", 123);
    await nextTick();
    const applied = map.styleCalls.at(-1) as any;
    expect(applied.layers[1].paint).not.toHaveProperty("fill-color");
    expect(wrapper.find(".mut-map-preview__warn").text()).toContain("校验错误");
    expect(wrapper.find(".mut-map-preview__warn").text()).toContain("预览已忽略无效属性");

    wrapper.unmount();
  });

  it("地图错误通过 map/view 显示，点击关闭调用 ctx.map.clearError 清除", async () => {
    const { ctx, getMap } = createCtx();
    const wrapper = mountPreview(ctx);
    await flushPromises();
    const map = getMap();

    map.emit("error", { error: { message: "style boom" } });
    await nextTick();
    const errorBar = wrapper.find(".mut-map-preview__error");
    expect(errorBar.exists()).toBe(true);
    expect(errorBar.text()).toContain("style boom");
    expect(ctx.map.error).toBe("style boom");

    await errorBar.find("button").trigger("click");
    expect(ctx.map.error).toBe("");
    expect(wrapper.find(".mut-map-preview__error").exists()).toBe(false);

    wrapper.unmount();
  });

  it("瓦片加载错误以中文提示展示，同时保留 ctx.map.error 原始诊断信息", async () => {
    const { ctx, getMap } = createCtx();
    const wrapper = mountPreview(ctx);
    await flushPromises();
    const map = getMap();
    const raw = "AJAXError: Not Found (404): https://example.com/tiles/13/6672/3553.pbf";

    map.emit("error", { error: { message: raw } });
    await nextTick();
    const errorBar = wrapper.find(".mut-map-preview__error");
    expect(errorBar.exists()).toBe(true);
    expect(errorBar.text()).toContain("资源不存在（HTTP 404）：https://example.com/tiles/13/6672/3553.pbf");
    expect(errorBar.text()).not.toContain("AJAXError");
    expect(ctx.map.error).toBe(raw);

    await errorBar.find("button").trigger("click");
    expect(ctx.map.error).toBe("");
    wrapper.unmount();
  });

  it("挂载后添加导航控件；检查器模式切换样式并显示徽标", async () => {
    const { ctx, getMap } = createCtx();
    const wrapper = mountPreview(ctx);
    await flushPromises();
    const map = getMap();
    expect(map.controls).toHaveLength(2);
    expect(map.controls[0][0].constructor.name).toBe("ZoomControl");
    expect(map.controls[0][1]).toBe("top-right");
    expect(map.controls[1][1]).toBe("top-right");

    ctx.style.selectLayer(1);
    ctx.map.setInspectMode(true);
    await nextTick();
    expect(wrapper.find("[data-wd-key='map-inspect-badge']").text()).toBe("检查器模式");
    const inspectStyle = map.styleCalls.at(-1) as any;
    expect(inspectStyle.layers[0].id).toBe("__inspect-background");
    expect(inspectStyle.layers.at(-1).id).toBe(`${ctx.style.layers[1].id}__highlight`);

    ctx.map.setInspectMode(false);
    await nextTick();
    expect(wrapper.find("[data-wd-key='map-inspect-badge']").exists()).toBe(false);
    expect((map.styleCalls.at(-1) as any).layers[0].id).not.toBe("__inspect-background");
    wrapper.unmount();
  });

  it("普通模式点击地图显示图层弹窗，分组、计数并支持点击选中图层", async () => {
    const { ctx, getMap } = createCtx();
    const wrapper = mountPreview(ctx);
    await flushPromises();
    const map = getMap();
    const layer = ctx.style.layers[1] as any;
    const otherId = String(ctx.style.layers[2].id);
    map.features = [
      { id: 1, source: layer.source, sourceLayer: "places", layer: { id: layer.id, type: layer.type, source: layer.source }, properties: { name: "A" } },
      { id: 2, source: layer.source, sourceLayer: "places", layer: { id: layer.id, type: layer.type, source: layer.source }, properties: { name: "B" } },
      { id: 3, source: layer.source, sourceLayer: "places", layer: { id: otherId, type: "circle", source: layer.source }, properties: { name: "C" } },
    ];
    map.emit("click", { point: { x: 40, y: 50 }, lngLat: { lng: 113.3, lat: 23.1 } });
    await nextTick();
    const popup = wrapper.find("[data-wd-key='feature-layer-popup']");
    expect(popup.exists()).toBe(true);
    expect(popup.text()).toContain("places");
    expect(popup.find(`[data-wd-key='map-popup-layer:${layer.id}']`).text()).toContain("× 2");
    expect(popup.find(`[data-wd-key='map-popup-layer:${otherId}']`).exists()).toBe(true);
    expect(popup.attributes("style")).toContain("left: 52px");

    await popup.find(`[data-wd-key='map-popup-layer:${otherId}']`).trigger("click");
    expect(ctx.style.selectedLayerIndex).toBe(2);
    expect(wrapper.find("[data-wd-key='feature-layer-popup']").exists()).toBe(false);

    // 点击空白关闭
    map.features = [];
    map.emit("click", { point: { x: 10, y: 10 }, lngLat: { lng: 113.3, lat: 23.1 } });
    await nextTick();
    expect(wrapper.find("[data-wd-key='feature-layer-popup']").exists()).toBe(false);
    wrapper.unmount();
  });

  it("地图平移/缩放后弹窗跟随要素锚点投影，锚点移出可视区域时关闭", async () => {
    const { ctx, getMap } = createCtx();
    const wrapper = mountPreview(ctx);
    await flushPromises();
    const map = getMap();
    const layer = ctx.style.layers[1] as any;
    map.features = [
      { id: 1, source: layer.source, sourceLayer: "places", layer: { id: layer.id, type: layer.type, source: layer.source }, properties: { name: "A" } },
    ];
    map.emit("click", { point: { x: 40, y: 50 }, lngLat: { lng: 113.3, lat: 23.1 } });
    await nextTick();
    const popup = wrapper.find("[data-wd-key='feature-layer-popup']");
    expect(popup.exists()).toBe(true);
    expect(popup.attributes("style")).toContain("left: 52px");

    map.projectResult = { x: 120, y: 140 };
    map.emit("moveend", {});
    await nextTick();
    expect(popup.attributes("style")).toContain("left: 132px");
    expect(popup.attributes("style")).toContain("top: 152px");

    Object.defineProperty(wrapper.element, "clientWidth", { value: 500, configurable: true });
    Object.defineProperty(wrapper.element, "clientHeight", { value: 400, configurable: true });
    map.projectResult = { x: -1, y: 140 };
    map.emit("moveend", {});
    await nextTick();
    expect(wrapper.find("[data-wd-key='feature-layer-popup']").exists()).toBe(false);
    wrapper.unmount();
  });

  it("检查器模式悬停显示去重后的要素属性弹窗，移出后隐藏", async () => {
    const { ctx, getMap } = createCtx();
    const wrapper = mountPreview(ctx);
    await flushPromises();
    const map = getMap();
    ctx.map.setInspectMode(true);
    map.features = [
      {
        id: 7,
        source: "places",
        sourceLayer: "water",
        layer: { id: "water__highlight", type: "fill", source: "places", "source-layer": "water" },
        properties: { class: "lake", meta: { a: 1 } },
        geometry: { type: "Polygon" },
      },
      {
        id: 8,
        source: "places",
        sourceLayer: "water",
        layer: { id: "water", type: "fill", source: "places", "source-layer": "water" },
        properties: { class: "lake", meta: { a: 1 } },
        geometry: { type: "Polygon" },
      },
    ];
    map.emit("mousemove", { point: { x: 30, y: 40 }, lngLat: { lng: 113.3, lat: 23.1 } });
    await nextTick();
    const popup = wrapper.find("[data-wd-key='feature-property-popup']");
    expect(popup.exists()).toBe(true);
    expect(popup.text()).toContain("places: water × 2");
    expect(popup.text()).toContain("$typePolygon");
    expect(popup.text()).toContain("classlake");
    expect(popup.text()).toContain("meta{\"a\":1}");

    // GeoJSON 图层没有 source-layer 时，标题只显示 source，不留下孤立的冒号
    map.features = [{
      id: 9,
      source: "places",
      sourceLayer: "",
      layer: { id: "dot-circle", type: "circle", source: "places" },
      properties: { name: "center" },
      geometry: { type: "Point" },
    }];
    map.emit("mousemove", { point: { x: 30, y: 40 }, lngLat: { lng: 113.3, lat: 23.1 } });
    await nextTick();
    expect(wrapper.find("[data-wd-key='feature-property-popup']").text()).toContain("places");
    expect(wrapper.find("[data-wd-key='feature-property-popup'] .mut-map-popup__sublayer").text()).not.toContain("places:");

    // 点击会固定属性弹窗（blockHoverPopupOnClick），移出要素/鼠标离开画布都不再关闭
    map.emit("click", { point: { x: 30, y: 40 }, lngLat: { lng: 113.3, lat: 23.1 } });
    await nextTick();
    expect(wrapper.find("[data-wd-key='feature-property-popup']").exists()).toBe(true);

    map.emit("mousemove", { point: { x: 99, y: 99 }, lngLat: { lng: 113.3, lat: 23.1 } });
    await nextTick();
    expect(wrapper.find("[data-wd-key='feature-property-popup']").attributes("style")).toContain("left: 42px");
    map.features = [];
    map.emit("mouseout", {});
    await nextTick();
    expect(wrapper.find("[data-wd-key='feature-property-popup']").exists()).toBe(true);

    // 关闭按钮解除固定并清除弹窗，之后悬停重新生效
    await wrapper.find("[data-wd-key='feature-property-popup'] .mut-map-popup__close").trigger("click");
    expect(wrapper.find("[data-wd-key='feature-property-popup']").exists()).toBe(false);
    map.features = [{ id: 7, source: "places", sourceLayer: "water", properties: { class: "lake" }, geometry: { type: "Polygon" } }];
    map.emit("mousemove", { point: { x: 44, y: 55 }, lngLat: { lng: 113.3, lat: 23.1 } });
    await nextTick();
    expect(wrapper.find("[data-wd-key='feature-property-popup']").exists()).toBe(true);
    map.features = [];
    map.emit("mouseout", {});
    await nextTick();
    expect(wrapper.find("[data-wd-key='feature-property-popup']").exists()).toBe(false);

    // 点击空白同样解除固定
    map.features = [{ id: 7, source: "places", sourceLayer: "water", properties: { class: "lake" }, geometry: { type: "Polygon" } }];
    map.emit("click", { point: { x: 20, y: 20 }, lngLat: { lng: 113.3, lat: 23.1 } });
    await nextTick();
    expect(wrapper.find("[data-wd-key='feature-property-popup']").exists()).toBe(true);
    map.features = [];
    map.emit("click", { point: { x: 10, y: 10 }, lngLat: { lng: 113.3, lat: 23.1 } });
    await nextTick();
    expect(wrapper.find("[data-wd-key='feature-property-popup']").exists()).toBe(false);
    wrapper.unmount();
  });

  it("地点搜索展示结果并在选择后飞行/适应范围", async () => {
    const searchProvider = async (query: string) => query === "none" ? [] : [{
      id: "1",
      placeName: "越秀公园",
      center: [113.26, 23.14] as [number, number],
      bbox: [113.25, 23.13, 113.27, 23.15] as [number, number, number, number],
    }];
    const { ctx, getMap } = createCtx({ searchProvider });
    const wrapper = mountPreview(ctx);
    await flushPromises();
    const map = getMap();

    await wrapper.find("[data-wd-key='map-search-input']").setValue("越秀");
    await wrapper.find("form").trigger("submit");
    await flushPromises();
    const result = wrapper.find("[data-wd-key='map-search-result:0']");
    expect(result.text()).toBe("越秀公园");
    expect(wrapper.find("[data-wd-key='map-search-input']").attributes("aria-controls")).toBe("map-search-results-list");
    expect(wrapper.find("[data-wd-key='map-search-input']").attributes("aria-expanded")).toBe("true");
    await result.trigger("click");
    expect(map.cameraCalls[0]).toEqual(["fitBounds", [[[113.25, 23.13], [113.27, 23.15]], { padding: 40, maxZoom: 14 }]]);
    expect(wrapper.find("[data-wd-key='map-search-results']").exists()).toBe(false);

    await wrapper.find("[data-wd-key='map-search-input']").setValue("none");
    await wrapper.find("form").trigger("submit");
    await flushPromises();
    expect(wrapper.find(".mut-map-preview__search-empty").text()).toBe("未找到匹配地点");
    // 仅错误提示时不存在 listbox，不声明 aria-expanded 或指向缺失 id 的 aria-controls
    expect(wrapper.find("[data-wd-key='map-search-input']").attributes("aria-expanded")).toBe("false");
    expect(wrapper.find("[data-wd-key='map-search-input']").attributes("aria-controls")).toBeUndefined();
    await wrapper.find(".mut-map-preview__search .mut-link-btn").trigger("click");
    expect((wrapper.find("[data-wd-key='map-search-input']").element as HTMLInputElement).value).toBe("");

    // 空结果后清空输入并提交：清除旧结果/未找到提示，不残留过期空状态
    await wrapper.find("[data-wd-key='map-search-input']").setValue("none");
    await wrapper.find("form").trigger("submit");
    await flushPromises();
    expect(wrapper.find(".mut-map-preview__search-empty").text()).toBe("未找到匹配地点");
    await wrapper.find("[data-wd-key='map-search-input']").setValue("");
    await wrapper.find("form").trigger("submit");
    await flushPromises();
    expect(wrapper.find("[data-wd-key='map-search-results']").exists()).toBe(false);
    expect(wrapper.find(".mut-map-preview__search-empty").exists()).toBe(false);
    wrapper.unmount();
  });

  it("搜索竞态只采用最后一次请求，清空加载中搜索后不复活迟到结果", async () => {
    const pending: Array<(value: any[]) => void> = [];
    const searchProvider = vi.fn(() => new Promise<any[]>(resolve => {
      pending.push(resolve);
    }));
    const { ctx } = createCtx({ searchProvider });
    const wrapper = mountPreview(ctx);
    await flushPromises();
    const input = wrapper.find("[data-wd-key='map-search-input']");
    const submit = () => wrapper.find("form").trigger("submit");
    const result = (placeName: string) => ({
      id: placeName,
      placeName,
      center: [113.3, 23.1] as [number, number],
    });

    await input.setValue("first");
    await submit();
    await input.setValue("second");
    await submit();
    pending[1]!([result("Second Result")]);
    await flushPromises();
    expect(wrapper.find("[data-wd-key='map-search-result:0']").text()).toBe("Second Result");

    pending[0]!([result("First Result")]);
    await flushPromises();
    expect(wrapper.find("[data-wd-key='map-search-result:0']").text()).toBe("Second Result");

    await input.setValue("slow");
    await submit();
    expect(wrapper.find("[data-wd-key='map-search-submit']").text()).toBe("…");
    await wrapper.find(".mut-map-preview__search .mut-link-btn").trigger("click");
    expect((input.element as HTMLInputElement).value).toBe("");
    expect(wrapper.find("[data-wd-key='map-search-submit']").text()).toBe("搜索");
    pending[2]!([result("Late Result")]);
    await flushPromises();
    expect(wrapper.find("[data-wd-key='map-search-results']").exists()).toBe(false);
    expect(wrapper.find(".mut-map-preview__search-empty").exists()).toBe(false);
    wrapper.unmount();
  });

  it("搜索结果显示组合框语义并支持方向键、回车选择与 Escape 关闭", async () => {
    const items = [
      { id: "a", placeName: "第一公园", center: [113.21, 23.11] as [number, number], bbox: [113.2, 23.1, 113.22, 23.12] as [number, number, number, number] },
      { id: "b", placeName: "第二公园", center: [113.22, 23.12] as [number, number], bbox: [113.21, 23.11, 113.23, 23.13] as [number, number, number, number] },
      { id: "c", placeName: "第三公园", center: [113.23, 23.13] as [number, number], bbox: [113.22, 23.12, 113.24, 23.14] as [number, number, number, number] },
    ];
    const searchProvider = vi.fn(async () => items);
    const { ctx, getMap } = createCtx({ searchProvider });
    const wrapper = mountPreview(ctx);
    await flushPromises();
    const map = getMap();
    const input = wrapper.find("[data-wd-key='map-search-input']");
    const submit = () => wrapper.find("form").trigger("submit");

    await input.setValue("公园");
    await submit();
    await flushPromises();
    expect(input.attributes("role")).toBe("combobox");
    expect(input.attributes("aria-expanded")).toBe("true");
    expect(input.attributes("aria-activedescendant")).toBe("map-search-option-0");
    expect(wrapper.find("[data-wd-key='map-search-results'] [role='listbox']").exists()).toBe(true);
    const options = wrapper.findAll("[role='option']");
    expect(options).toHaveLength(3);
    expect(options[0].attributes("aria-selected")).toBe("true");
    expect(options[0].classes()).toContain("is-active");
    expect(wrapper.find(".mut-map-preview__search-count").text()).toContain("3");
    expect(wrapper.find("[data-wd-key='map-search-status']").text()).toContain("3 个地点");

    await input.trigger("keydown", { key: "ArrowDown" });
    expect(input.attributes("aria-activedescendant")).toBe("map-search-option-1");
    expect(wrapper.findAll("[role='option']")[1].classes()).toContain("is-active");
    await input.trigger("keydown", { key: "ArrowUp" });
    expect(input.attributes("aria-activedescendant")).toBe("map-search-option-0");
    await input.trigger("keydown", { key: "ArrowUp" });
    expect(input.attributes("aria-activedescendant")).toBe("map-search-option-2");

    await input.trigger("keydown", { key: "Enter" });
    expect((input.element as HTMLInputElement).value).toBe("第三公园");
    expect(wrapper.find("[data-wd-key='map-search-results']").exists()).toBe(false);
    expect(input.attributes("aria-expanded")).toBe("false");
    expect(map.cameraCalls[0]![0]).toBe("fitBounds");

    // Escape 先关闭结果并保留查询，再按一次清空查询
    await input.setValue("公园");
    await submit();
    await flushPromises();
    await input.trigger("keydown", { key: "Escape" });
    expect((input.element as HTMLInputElement).value).toBe("公园");
    expect(wrapper.find("[data-wd-key='map-search-results']").exists()).toBe(false);
    await input.trigger("keydown", { key: "Escape" });
    expect((input.element as HTMLInputElement).value).toBe("");

    // 手动清空输入框会关闭旧结果并取消在途搜索
    await input.setValue("公园");
    await submit();
    await flushPromises();
    expect(wrapper.find("[data-wd-key='map-search-results']").exists()).toBe(true);
    await input.setValue("");
    await flushPromises();
    expect(wrapper.find("[data-wd-key='map-search-results']").exists()).toBe(false);
    wrapper.unmount();
  });

  it("修改查询词后立即收起旧结果，回车不会选中旧地点，输入中的旧请求不复活", async () => {
    const pending: Array<(value: any[]) => void> = [];
    const searchProvider = vi.fn((query: string) => {
      if (query === "越秀") {
        return Promise.resolve([{
          id: "yx",
          placeName: "越秀公园",
          center: [113.26, 23.14] as [number, number],
          bbox: [113.25, 23.13, 113.27, 23.15] as [number, number, number, number],
        }]);
      }
      return new Promise<any[]>(resolve => { pending.push(resolve); });
    });
    const { ctx, getMap } = createCtx({ searchProvider });
    const wrapper = mountPreview(ctx);
    await flushPromises();
    const map = getMap();
    const input = wrapper.find("[data-wd-key='map-search-input']");
    const submit = () => wrapper.find("form").trigger("submit");

    await input.setValue("越秀");
    await submit();
    await flushPromises();
    expect(wrapper.find("[data-wd-key='map-search-result:0']").text()).toBe("越秀公园");
    expect(input.attributes("aria-expanded")).toBe("true");

    // 手动把查询改成另一个词但还没提交：旧结果必须收起，回车不会触发对旧地点的飞行
    await input.setValue("越秀公园");
    await flushPromises();
    expect(wrapper.find("[data-wd-key='map-search-results']").exists()).toBe(false);
    expect(input.attributes("aria-expanded")).toBe("false");
    await input.trigger("keydown", { key: "Enter" });
    expect(map.cameraCalls).toHaveLength(0);

    // 提交新查询进入加载态后再改写查询：取消加载且迟到结果不显示
    await input.setValue("天河");
    await submit();
    expect(wrapper.find("[data-wd-key='map-search-submit']").text()).toBe("…");
    await input.setValue("天河区");
    expect(wrapper.find("[data-wd-key='map-search-submit']").text()).toBe("搜索");
    pending[0]!([{ id: "th", placeName: "天河体育中心", center: [113.32, 23.13] as [number, number] }]);
    await flushPromises();
    expect(wrapper.find("[data-wd-key='map-search-results']").exists()).toBe(false);
    expect(wrapper.find(".mut-map-preview__search-empty").exists()).toBe(false);
    wrapper.unmount();
  });
});