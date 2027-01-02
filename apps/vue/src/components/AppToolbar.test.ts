// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import pkg from "../../../../package.json";
import { flushPromises, mount } from "@vue/test-utils";
import { Context } from "cordis";
import { SpecService, StyleService } from "@maputnik/cordis";
import { UiService, vueCordisPlugin } from "@maputnik/vue-ui";
import AppToolbar from "./AppToolbar.vue";
import { createDemoStyle } from "../demo-style";
import { resetThemeForTests, THEME_STORAGE_KEY } from "../composables/useTheme";

function createCtx(initialStyle = createDemoStyle()) {
  const ctx = new Context();
  ctx.plugin(SpecService);
  ctx.plugin(StyleService, { initialStyle });
  ctx.plugin(UiService);
  return ctx;
}

function styleWithRenderer(renderer: string) {
  const style = createDemoStyle();
  return { ...style, metadata: { ...(style.metadata ?? {}), "maputnik:renderer": renderer } };
}

function mountToolbar(ctx = createCtx()) {
  return mount(AppToolbar, { global: { plugins: [[vueCordisPlugin, ctx]] } });
}

function makeFileInput(files: File[]) {
  const input = document.createElement("input");
  input.type = "file";
  Object.defineProperty(input, "files", { value: files, configurable: true });
  return input;
}

describe("AppToolbar", () => {
  it("展示样式名与校验状态，初始撤销/重做均禁用", () => {
    const wrapper = mountToolbar();
    expect(wrapper.find(".mut-toolbar__style").text()).toBe("Maputnik Vue 演示样式");
    expect(wrapper.find("[data-wd-key='toolbar-validation']").text()).toBe("校验通过");
    expect((wrapper.find("[data-wd-key='toolbar-undo']").element as HTMLButtonElement).disabled).toBe(true);
    expect((wrapper.find("[data-wd-key='toolbar-redo']").element as HTMLButtonElement).disabled).toBe(true);
  });

  it("畸形样式名回退到样式 ID 或未命名样式，不显示 JSON / [object Object]", () => {
    const withId = { ...createDemoStyle(), id: "style-42", name: { x: 1 } } as any;
    const wrapper = mountToolbar(createCtx(withId));
    expect(wrapper.find(".mut-toolbar__style-name").text()).toBe("style-42");
    expect(wrapper.find(".mut-toolbar__style").attributes("title")).toBe("style-42");

    const malformedId = { ...createDemoStyle(), id: { x: 1 }, name: ["a", "b"] } as any;
    const fallback = mountToolbar(createCtx(malformedId));
    expect(fallback.find(".mut-toolbar__style-name").text()).toBe("未命名样式");
    expect(fallback.find(".mut-toolbar__style").attributes("title")).toBe("未命名样式");
  });

  it("可切换浅色/深色主题并持久化到 localStorage", async () => {
    localStorage.removeItem(THEME_STORAGE_KEY);
    resetThemeForTests();
    const wrapper = mountToolbar();
    const toggle = wrapper.find("[data-wd-key='toolbar-theme-toggle']");
    expect(toggle.exists()).toBe(true);
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(toggle.find("[data-icon='moon']").exists()).toBe(true);
    expect(toggle.attributes("aria-label")).toBe("切换到深色主题");

    await toggle.trigger("click");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(document.documentElement.style.colorScheme).toBe("dark");
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    expect(toggle.attributes("aria-pressed")).toBe("true");
    expect(toggle.find("[data-icon='sun']").exists()).toBe(true);
    expect(toggle.attributes("aria-label")).toBe("切换到浅色主题");

    await toggle.trigger("click");
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
    expect(toggle.find("[data-icon='moon']").exists()).toBe(true);
    wrapper.unmount();
  });

  it("样式变化后撤销 / 重做按钮可用，点击分别调用 StyleService.undo / redo", async () => {
    const ctx = createCtx();
    const wrapper = mountToolbar(ctx);
    ctx.style.changeLayerProperty(0, "paint", "background-color", "#123456");
    await wrapper.vm.$nextTick();
    expect((wrapper.find("[data-wd-key='toolbar-undo']").element as HTMLButtonElement).disabled).toBe(false);

    await wrapper.find("[data-wd-key='toolbar-undo']").trigger("click");
    expect((ctx.style.layers[0] as any).paint["background-color"]).toBe("#eef2f6");
    expect((wrapper.find("[data-wd-key='toolbar-undo']").element as HTMLButtonElement).disabled).toBe(true);
    expect((wrapper.find("[data-wd-key='toolbar-redo']").element as HTMLButtonElement).disabled).toBe(false);

    await wrapper.find("[data-wd-key='toolbar-redo']").trigger("click");
    expect((ctx.style.layers[0] as any).paint["background-color"]).toBe("#123456");
  });

  it("新建空白样式 / 载入演示样式", async () => {
    const ctx = createCtx();
    const wrapper = mountToolbar(ctx);

    await wrapper.find("[data-wd-key='toolbar-new-blank']").trigger("click");
    expect(ctx.style.layers).toHaveLength(0);
    expect(wrapper.find("[data-wd-key='toolbar-toast']").text()).toBe("已新建空白样式");
    expect(wrapper.find(".mut-toolbar__style").text()).toBe("空白样式");

    await wrapper.find("[data-wd-key='toolbar-load-demo']").trigger("click");
    expect(ctx.style.layers).toHaveLength(6);
    expect(wrapper.find("[data-wd-key='toolbar-toast']").text()).toBe("已载入演示样式");
  });

  it("包含品牌链接、语言选择器、视图选择器与键盘跳转链接", async () => {
    const wrapper = mountToolbar();
    const lang = wrapper.find("[data-wd-key='maputnik-lang-select']");
    expect(wrapper.find("[data-wd-key='nav:language']").exists()).toBe(true);
    expect(lang.exists()).toBe(true);
    expect(lang.findAll("option")).toHaveLength(1);
    expect((lang.element as HTMLSelectElement).value).toBe("zh");

    const brand = wrapper.find(".mut-toolbar__logo-link");
    expect(brand.attributes("href")).toBe("https://github.com/maplibre/maputnik");
    expect(brand.text()).toContain("maputnik");
    expect(brand.text()).toContain(`v${pkg.version}`);
    expect(wrapper.find(".mut-toolbar__logo").attributes("alt")).toBe("GitHub上的Maputnik");

    // React 兼容 key 直接挂在可交互控件上
    expect(wrapper.find("button[data-wd-key='nav:open']").exists()).toBe(true);
    expect(wrapper.find("button[data-wd-key='nav:maplibre-settings']").exists()).toBe(true);
    expect(wrapper.find("a[data-wd-key='nav:help']").exists()).toBe(true);
    const viewLabel = wrapper.find("[data-wd-key='nav:inspect']");
    expect(viewLabel.text()).toContain("视图");
    const viewSelect = viewLabel.find("[data-wd-key='maputnik-select']");
    expect(viewSelect.findAll("option").map(option => option.text())).toEqual([
      "地图",
      "检查",
      "绿色盲滤镜",
      "红色盲滤镜",
      "蓝色盲滤镜",
      "全色盲滤镜",
    ]);

    expect(wrapper.find("[data-wd-key='root:skip:layer-list']").exists()).toBe(true);
    expect(wrapper.find("[data-wd-key='root:skip:layer-editor']").exists()).toBe(true);
    expect(wrapper.find("[data-wd-key='root:skip:map-view']").exists()).toBe(true);
  });

  it("调试设置入口按当前渲染器切换标题并归一化内联 Mapbox 版本写法", () => {
    const ol = mountToolbar(createCtx(styleWithRenderer("ol")));
    const olButton = ol.find("[data-wd-key='nav:maplibre-settings']");
    expect(olButton.text()).toBe("OpenLayers 设置");
    expect(olButton.attributes("title")).toBe("OpenLayers 设置 (!)");
    ol.unmount();

    const mapbox = mountToolbar(createCtx(styleWithRenderer("mapboxgl@1.13")));
    const mapboxButton = mapbox.find("[data-wd-key='nav:maplibre-settings']");
    expect(mapboxButton.text()).toBe("Mapbox 设置");
    expect(mapboxButton.attributes("title")).toBe("Mapbox 设置 (!)");
    mapbox.unmount();
  });

  it("地图跳过链接优先聚焦当前渲染器画布（含 Mapbox GL canvas）", async () => {
    const ctx = createCtx();
    const wrapper = mountToolbar(ctx);
    const mapboxCanvas = document.createElement("div");
    mapboxCanvas.className = "mapboxgl-canvas";
    mapboxCanvas.tabIndex = 0;
    document.body.appendChild(mapboxCanvas);
    try {
      await wrapper.find("[data-wd-key='root:skip:map-view']").trigger("click");
      expect(document.activeElement).toBe(mapboxCanvas);
    } finally {
      mapboxCanvas.remove();
    }
  });

  it("OpenLayers viewport 不可聚焦时地图跳过链接回退到地图容器", async () => {
    const ctx = createCtx();
    const wrapper = mountToolbar(ctx);
    const olViewport = document.createElement("div");
    olViewport.className = "ol-viewport";
    olViewport.focus = vi.fn();
    const fallback = document.createElement("div");
    fallback.id = "skip-target-map";
    fallback.tabIndex = -1;
    document.body.appendChild(olViewport);
    document.body.appendChild(fallback);
    try {
      await wrapper.find("[data-wd-key='root:skip:map-view']").trigger("click");
      expect(olViewport.focus).toHaveBeenCalled();
      expect(document.activeElement).toBe(fallback);
    } finally {
      olViewport.remove();
      fallback.remove();
    }
  });

  it("宽度不足时把低优先级入口收进 nav:menu 溢出菜单", async () => {
    const ctx = createCtx();
    const wrapper = mountToolbar(ctx);
    const wrap = wrapper.find(".mut-toolbar__actions-wrap").element as HTMLElement;
    Object.defineProperty(wrap, "clientWidth", { value: 100, configurable: true });
    const measure = wrapper.find(".mut-toolbar__measure").element as HTMLElement;
    Array.from(measure.children).forEach((child) => {
      Object.defineProperty(child, "getBoundingClientRect", {
        value: () => ({ width: 60, height: 30, left: 0, top: 0, right: 60, bottom: 30, x: 0, y: 0, toJSON: () => ({}) }),
        configurable: true,
      });
    });
    window.dispatchEvent(new Event("resize"));
    await nextTick();

    expect(wrapper.find(".mut-toolbar__actions [data-wd-key='nav:open']").exists()).toBe(false);
    expect(wrapper.find("[data-wd-key='nav:menu']").exists()).toBe(true);
    await wrapper.find("[data-wd-key='nav:menu']").trigger("click");
    const menu = wrapper.find("[data-wd-key='nav:menu-dropdown']");
    expect(menu.exists()).toBe(true);
    expect(menu.find("[data-wd-key='nav:open']").exists()).toBe(true);
    expect(menu.find("[data-wd-key='nav:language']").exists()).toBe(true);
    expect(menu.find("[data-wd-key='toolbar-download-json']").exists()).toBe(true);

    await menu.find("[data-wd-key='nav:open']").trigger("click");
    expect(wrapper.emitted("open-modal")?.[0]).toEqual(["open"]);
    expect(wrapper.find("[data-wd-key='nav:menu-dropdown']").exists()).toBe(false);

    // 菜单内也可切换视图
    await wrapper.find("[data-wd-key='nav:menu']").trigger("click");
    await wrapper.find("[data-wd-key='nav:menu-dropdown'] [data-wd-key='maputnik-select']").setValue("filter-protanopia");
    expect(wrapper.emitted("update:mapView")?.at(-1)).toEqual(["filter-protanopia"]);
    expect(wrapper.find("[data-wd-key='nav:menu-dropdown']").exists()).toBe(false);
  });

  it("工具栏下载 JSON 使用导出序列化并替换文件名中的非法字符", async () => {
    const ctx = createCtx();
    const style = createDemoStyle();
    style.id = "probe-style";
    style.name = "My Demo Style";
    style.sources = {
      openmaptiles: { type: "vector", url: "https://api.maptiler.com/tiles.json?key={key}" },
    } as any;
    style.layers = [{ id: "bg", type: "background" } as any];
    style.metadata = {
      ...(style.metadata as any),
      "maputnik:openmaptiles_access_token": "secret-token",
    };
    ctx.style.load(style);
    const wrapper = mountToolbar(ctx);

    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    const createObjectURL = vi.fn((_blob: Blob) => "blob:toolbar-download");
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, "createObjectURL", { value: createObjectURL, configurable: true, writable: true });
    Object.defineProperty(URL, "revokeObjectURL", { value: revokeObjectURL, configurable: true, writable: true });
    let clickedDownload = "";
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      clickedDownload = this.download;
    });

    try {
      let item = wrapper.find(".mut-toolbar__actions [data-wd-key='toolbar-download-json']");
      if (!item.exists()) {
        await wrapper.find("[data-wd-key='nav:menu']").trigger("click");
        item = wrapper.find("[data-wd-key='nav:menu-dropdown'] [data-wd-key='toolbar-download-json']");
      }
      expect(item.exists()).toBe(true);
      await item.trigger("click");

      expect(createObjectURL).toHaveBeenCalledTimes(1);
      expect(clickedDownload).toBe("my_demo_style.json");
      const blob = createObjectURL.mock.calls[0][0] as Blob;
      const parsed = JSON.parse(await blob.text());
      expect(parsed.sources.openmaptiles.url).toBe("https://api.maptiler.com/tiles.json?key=secret-token");
      expect(parsed.metadata["maputnik:openmaptiles_access_token"]).toBeUndefined();
      expect(wrapper.find("[data-wd-key='toolbar-toast']").text()).toBe("已导出 JSON");
      // 下载触发后稍等异步 revoke
      await new Promise(resolve => setTimeout(resolve, 10));
      expect(revokeObjectURL).toHaveBeenCalledWith("blob:toolbar-download");
    } finally {
      clickSpy.mockRestore();
      if (originalCreate) Object.defineProperty(URL, "createObjectURL", { value: originalCreate, configurable: true, writable: true });
      else delete (URL as any).createObjectURL;
      if (originalRevoke) Object.defineProperty(URL, "revokeObjectURL", { value: originalRevoke, configurable: true, writable: true });
      else delete (URL as any).revokeObjectURL;
      wrapper.unmount();
    }
  });

  it("校验错误数量展示在工具栏上", async () => {
    const ctx = createCtx();
    const wrapper = mountToolbar(ctx);
    ctx.style.changeLayerProperty(1, "paint", "fill-color", "not-a-color");
    await wrapper.vm.$nextTick();
    const status = wrapper.find("[data-wd-key='toolbar-validation']");
    expect(status.text()).toContain("校验错误");
    expect(status.classes()).toContain("has-errors");
  });

  it("导入合法 JSON 样式文件", async () => {
    const ctx = createCtx();
    const wrapper = mountToolbar(ctx);
    const style = {
      version: 8,
      id: "imported-style",
      name: "导入的样式",
      sources: {},
      layers: [{ id: "bg", type: "background" }],
    };
    const input = makeFileInput([new File([JSON.stringify(style)], "imported.json", { type: "application/json" })]);
    const fileInput = wrapper.find("[data-wd-key='toolbar-file-input']");
    Object.defineProperty(fileInput.element, "files", { value: input.files, configurable: true });

    await fileInput.trigger("change");
    await flushPromises();
    await flushPromises();

    expect(ctx.style.style.id).toBe("imported-style");
    expect(ctx.style.layers.map(layer => layer.id)).toEqual(["bg"]);
    expect(wrapper.find("[data-wd-key='toolbar-toast']").text()).toBe("已导入 imported.json");
  });

  it("工具栏导入拒绝缺失 sources、数组 sources 或非对象样式，并保持当前样式不变", async () => {
    const ctx = createCtx();
    const originalId = ctx.style.style.id;
    const wrapper = mountToolbar(ctx);
    const fileInput = wrapper.find("[data-wd-key='toolbar-file-input']");
    const cases: Array<[unknown, string]> = [
      [{ version: 8, layers: [] }, "缺少 sources 对象"],
      [{ version: 8, layers: [], sources: [] }, "缺少 sources 对象"],
      [{ version: 7, layers: [], sources: {} }, "version"],
      [[], "必须是 JSON 对象"],
      [{ version: 8, layers: [null], sources: {} }, "每个图层"],
      [{ version: 8, layers: [{ id: 1, type: "background" }], sources: {} }, "每个图层"],
      [{ version: 8, layers: [], sources: { broken: "oops" } }, "每个数据源"],
    ];
    for (const [payload, expected] of cases) {
      Object.defineProperty(fileInput.element, "files", {
        value: [new File([JSON.stringify(payload)], "invalid.json", { type: "application/json" })],
        configurable: true,
      });
      await fileInput.trigger("change");
      await flushPromises();
      const toast = wrapper.find("[data-wd-key='toolbar-toast']");
      expect(toast.text()).toContain("导入失败");
      expect(toast.text()).toContain(expected);
      expect(ctx.style.layers).toHaveLength(6);
      expect(ctx.style.style.id).toBe(originalId);
    }
  });

  it("导入非法文件时提示错误且不覆盖当前样式", async () => {
    const ctx = createCtx();
    const wrapper = mountToolbar(ctx);
    const fileInput = wrapper.find("[data-wd-key='toolbar-file-input']");
    Object.defineProperty(fileInput.element, "files", {
      value: [new File(["not valid json"], "bad.json", { type: "application/json" })],
      configurable: true,
    });

    await fileInput.trigger("change");
    await flushPromises();
    await flushPromises();

    expect(ctx.style.layers).toHaveLength(6);
    const toast = wrapper.find("[data-wd-key='toolbar-toast']");
    expect(toast.text()).toContain("导入失败");
    expect(toast.text()).toContain("JSON 格式");
    expect(toast.text()).not.toContain("Unexpected");
    expect(toast.classes()).toContain("is-error");
  });
});