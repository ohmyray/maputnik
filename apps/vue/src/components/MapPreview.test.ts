// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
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
    return [];
  }

  project() {
    return { x: 0, y: 0 };
  }

  unproject() {
    return { lng: 0, lat: 0 };
  }
}

function createCtx() {
  const ctx = new Context();
  ctx.plugin(SpecService);
  ctx.plugin(StyleService, { initialStyle: createDemoStyle() });
  let created: FakeMap | undefined;
  ctx.plugin(MapService, {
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
});