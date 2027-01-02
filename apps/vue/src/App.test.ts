// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { defineComponent } from "vue";
import { Context } from "cordis";
import { SpecService, StyleService } from "@maputnik/cordis";
import { MapService } from "@maputnik/map";
import { UiService, layerEditorPlugin, layerListPlugin, vueCordisPlugin } from "@maputnik/vue-ui";
import App from "./App.vue";
import { createDemoStyle } from "./demo-style";
import { hashStyle } from "@maputnik/core";

const RightDummy = defineComponent({ template: "<div class='right-dummy'>地图占位</div>" });

function createCtx() {
  const ctx = new Context();
  ctx.plugin(SpecService);
  ctx.plugin(StyleService, { initialStyle: createDemoStyle() });
  ctx.plugin(MapService);
  ctx.plugin(UiService);
  ctx.plugin(layerListPlugin);
  ctx.plugin(layerEditorPlugin);
  ctx.ui.registerPanel({ id: "right-dummy", area: "right", title: "右侧占位", order: 10, component: RightDummy });
  return ctx;
}

function mountApp(ctx = createCtx()) {
  return mount(App, { global: { plugins: [[vueCordisPlugin, ctx]] } });
}

describe("App 外壳", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("按 ui 服务注册的面板渲染可拖拽三栏布局与左右区域", () => {
    const wrapper = mountApp();
    const panels = wrapper.findAll("[data-panel-id]").map(node => node.attributes("data-panel-id"));
    expect(panels).toEqual(["layers", "layer-editor", "right-dummy"]);
    expect(wrapper.find(".right-dummy").text()).toBe("地图占位");
    expect(wrapper.find("[data-wd-key='sidebar-panel']").attributes("style")).toContain("width: 570px");
    expect(wrapper.find("[data-wd-key='layer-list-panel']").attributes("style")).toContain("width: 200px");
    expect(wrapper.find("[data-wd-key='inner-resize-handle']").attributes("role")).toBe("separator");
    expect(wrapper.find("[data-wd-key='sidebar-resize-handle']").attributes("aria-orientation")).toBe("vertical");
    // 与 React AppMessagePanel 一致：没有错误 / 提示时不显示底部消息面板
    expect(wrapper.find("[data-wd-key='validation-status']").exists()).toBe(false);
  });

  it("拖拽与键盘可调整三栏宽度并持久化到 localStorage", async () => {
    const wrapper = mountApp();
    const innerHandle = wrapper.find("[data-wd-key='inner-resize-handle']").element as HTMLElement;
    innerHandle.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: 100 }));
    window.dispatchEvent(new MouseEvent("pointermove", { clientX: 150 }));
    window.dispatchEvent(new MouseEvent("pointerup"));
    await wrapper.vm.$nextTick();
    expect(wrapper.find("[data-wd-key='layer-list-panel']").attributes("style")).toContain("width: 250px");
    expect(wrapper.find("[data-wd-key='sidebar-panel']").attributes("style")).toContain("width: 570px");

    const sidebarHandle = wrapper.find("[data-wd-key='sidebar-resize-handle']").element as HTMLElement;
    sidebarHandle.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: 100 }));
    window.dispatchEvent(new MouseEvent("pointermove", { clientX: 150 }));
    window.dispatchEvent(new MouseEvent("pointerup"));
    await wrapper.vm.$nextTick();
    expect(wrapper.find("[data-wd-key='sidebar-panel']").attributes("style")).toContain("width: 620px");
    expect(JSON.parse(localStorage.getItem("maputnik:vue:sidebar-layout")!)).toEqual({ listWidth: 250, drawerWidth: 370 });

    await wrapper.find("[data-wd-key='sidebar-resize-handle']").trigger("keydown", { key: "ArrowLeft" });
    expect(wrapper.find("[data-wd-key='sidebar-panel']").attributes("style")).toContain("width: 610px");
    expect(wrapper.find("[data-wd-key='layer-list-panel']").attributes("style")).toContain("width: 250px");
    wrapper.unmount();
  });

  it("校验错误展示在底部状态栏，点击错误项定位到对应图层", async () => {
    const ctx = createCtx();
    const wrapper = mountApp(ctx);
    ctx.style.changeLayerProperty(1, "paint", "fill-color", "not-a-color");
    await wrapper.vm.$nextTick();

    const status = wrapper.find("[data-wd-key='validation-status']");
    expect(status.text()).toContain("图层 'water'");
    const items = wrapper.findAll(".maputnik-message-panel-error");
    expect(items.length).toBeGreaterThan(0);
    expect(items[0].text()).toContain("图层 'water'：");
    expect(items[0].text()).toContain('无效的颜色值 "not-a-color"');
    expect(items[0].text()).toContain("切换到图层");
    expect(items[0].attributes("title")).toContain("无效的颜色值");
    expect(status.text()).not.toContain("color expected");

    expect(ctx.style.selectedLayerIndex).toBe(0);
    await items[0].find(".maputnik-message-panel__switch-button").trigger("click");
    expect(ctx.style.selectedLayerIndex).toBe(1);
  });

  it("Cmd/Ctrl+Z 撤销、Shift+Z 重做，输入控件内的按键不拦截", async () => {
    const ctx = createCtx();
    const wrapper = mountApp(ctx);
    ctx.style.changeLayerProperty(0, "paint", "background-color", "#123456");
    await wrapper.vm.$nextTick();

    // 输入框内不触发全局撤销
    const input = document.createElement("input");
    document.body.appendChild(input);
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "z", metaKey: true, bubbles: true }));
    expect((ctx.style.layers[0] as any).paint["background-color"]).toBe("#123456");

    window.dispatchEvent(new KeyboardEvent("keydown", { key: "z", metaKey: true }));
    await wrapper.vm.$nextTick();
    expect((ctx.style.layers[0] as any).paint["background-color"]).toBe("#eef2f6");

    window.dispatchEvent(new KeyboardEvent("keydown", { key: "z", metaKey: true, shiftKey: true }));
    await wrapper.vm.$nextTick();
    expect((ctx.style.layers[0] as any).paint["background-color"]).toBe("#123456");

    // 失焦后 Ctrl+Z 也可以撤销
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "z", ctrlKey: true }));
    await wrapper.vm.$nextTick();
    expect((ctx.style.layers[0] as any).paint["background-color"]).toBe("#eef2f6");

    input.remove();
    wrapper.unmount();
  });

  it("撤销后显示 diff 信息列表，错误文案带图层 ID 与切换提示", async () => {
    const ctx = createCtx();
    const wrapper = mountApp(ctx);
    ctx.style.changeLayerProperty(1, "paint", "fill-color", "not-a-color");
    await wrapper.vm.$nextTick();
    expect(wrapper.find(".maputnik-message-panel-error").text()).toContain("图层 'water'：");
    expect(wrapper.find(".maputnik-message-panel-error").text()).toContain('无效的颜色值 "not-a-color"');
    expect(wrapper.find(".maputnik-message-panel-error").text()).toContain("切换到图层");

    window.dispatchEvent(new KeyboardEvent("keydown", { key: "z", metaKey: true }));
    await wrapper.vm.$nextTick();
    const messages = wrapper.findAll(".mut-app__message").map(node => node.text());
    expect(messages.some(text => text.includes("Undo"))).toBe(true);
    wrapper.unmount();
  });

  it("支持同时打开多个弹窗并用逗号同步 URL；layer 参数校验样式哈希", async () => {
    const ctx = createCtx();
    const hash = hashStyle(ctx.style.style);
    history.replaceState(null, "", `/?modal=open,settings&layer=${hash}~1`);
    const wrapper = mountApp(ctx);
    await wrapper.vm.$nextTick();
    expect(wrapper.find("[data-wd-key='modal:open']").exists()).toBe(true);
    expect(wrapper.find("[data-wd-key='modal:settings']").exists()).toBe(true);
    expect(ctx.style.selectedLayerIndex).toBe(1);

    history.replaceState(null, "", "/?modal=open,settings,bogus&layer=12345~1");
    const wrapper2 = mountApp(createCtx());
    await wrapper2.vm.$nextTick();
    expect(wrapper2.find("[data-wd-key='modal:open']").exists()).toBe(true);
    expect(wrapper2.find("[data-wd-key='modal:settings']").exists()).toBe(true);
    expect(wrapper2.find("[data-wd-key='modal:debug']").exists()).toBe(false);
    history.replaceState(null, "", "/");
    wrapper.unmount();
    wrapper2.unmount();
  });

  it("工具栏按钮可打开全部弹窗，点击关闭按钮或按 Escape 关闭", async () => {
    const ctx = createCtx();
    const wrapper = mountApp(ctx);
    history.replaceState(null, "", "/");

    const entries: Array<[string, string]> = [
      ["nav:open", "modal:open"],
      ["nav:export", "modal:export"],
      ["nav:code-editor", "modal:code-editor"],
      ["nav:sources", "modal:sources"],
      ["nav:settings", "modal:settings"],
      ["toolbar-add-layer", "modal:add-layer"],
      ["nav:global-state", "modal:global-state"],
      ["toolbar-shortcuts", "modal:shortcuts"],
      ["nav:maplibre-settings", "modal:debug"],
    ];
    for (const [buttonKey, modalKey] of entries) {
      await wrapper.find(`[data-wd-key='${buttonKey}']`).trigger("click");
      expect(wrapper.find(`[data-wd-key='${modalKey}']`).exists(), `${buttonKey} -> ${modalKey}`).toBe(true);
      const modalName = modalKey.replace("modal:", "").replace(/-([a-z])/g, (_, char: string) => char.toUpperCase());
      expect(new URLSearchParams(location.search).get("modal")).toBe(modalName);
      await wrapper.find(`[data-wd-key='${modalKey}'] .mut-modal__close`).trigger("click");
      expect(wrapper.find(`[data-wd-key='${modalKey}']`).exists()).toBe(false);
      expect(new URLSearchParams(location.search).get("modal")).toBeNull();
    }

    await wrapper.find("[data-wd-key='toolbar-shortcuts']").trigger("click");
    window.dispatchEvent(new KeyboardEvent("keyup", { key: "Escape" }));
    await wrapper.vm.$nextTick();
    expect(wrapper.find("[data-wd-key='modal:shortcuts']").exists()).toBe(false);
    history.replaceState(null, "", "/");
    wrapper.unmount();
  });

  it("键盘快捷键打开弹窗、切换检查器/滤镜视图并同步 URL", async () => {
    const ctx = createCtx();
    const wrapper = mountApp(ctx);
    history.replaceState(null, "", "/");

    window.dispatchEvent(new KeyboardEvent("keyup", { key: "o" }));
    await wrapper.vm.$nextTick();
    expect(wrapper.find("[data-wd-key='modal:open']").exists()).toBe(true);
    window.dispatchEvent(new KeyboardEvent("keyup", { key: "?" }));
    await wrapper.vm.$nextTick();
    expect(wrapper.find("[data-wd-key='modal:shortcuts']").exists()).toBe(true);
    window.dispatchEvent(new KeyboardEvent("keyup", { key: "Escape" }));
    await wrapper.vm.$nextTick();

    window.dispatchEvent(new KeyboardEvent("keyup", { key: "i" }));
    await wrapper.vm.$nextTick();
    expect(wrapper.find(".mut-app").attributes("data-map-view")).toBe("inspect");
    expect(ctx.map.mapMode).toBe("inspect");
    expect(new URLSearchParams(location.search).get("view")).toBe("inspect");

    await wrapper.find("[data-wd-key='maputnik-select']").setValue("filter-protanopia");
    await wrapper.vm.$nextTick();
    expect(wrapper.find(".mut-app").classes()).toContain("mut-app--view-filter-protanopia");
    expect(ctx.map.mapMode).toBe("map");
    expect(new URLSearchParams(location.search).get("view")).toBe("filter-protanopia");

    window.dispatchEvent(new KeyboardEvent("keyup", { key: "i" }));
    await wrapper.vm.$nextTick();
    expect(wrapper.find(".mut-app").attributes("data-map-view")).toBe("map");

    for (const key of ["e", "d", "s", "g", "!"]) {
      window.dispatchEvent(new KeyboardEvent("keyup", { key }));
      await wrapper.vm.$nextTick();
      expect(wrapper.find(".mut-modal").exists(), key).toBe(true);
      window.dispatchEvent(new KeyboardEvent("keyup", { key: "Escape" }));
      await wrapper.vm.$nextTick();
    }
    history.replaceState(null, "", "/");
    wrapper.unmount();
  });

  it("弹窗打开时忽略后台字母快捷键，仅保留 ? 帮助与 Escape 关闭", async () => {
    const ctx = createCtx();
    const wrapper = mountApp(ctx);
    history.replaceState(null, "", "/");
    await wrapper.find("[data-wd-key='nav:settings']").trigger("click");
    expect(wrapper.find("[data-wd-key='modal:settings']").exists()).toBe(true);

    // 焦点在弹窗按钮上按 d / i / e 不应叠加其他弹窗或切换检查器视图
    const viewButton = wrapper.find("[data-wd-key='modal:settings.view-from-map']");
    (viewButton.element as HTMLElement).focus();
    for (const key of ["d", "i", "e"]) {
      window.dispatchEvent(new KeyboardEvent("keyup", { key }));
      await wrapper.vm.$nextTick();
    }
    expect(wrapper.findAll(".mut-modal")).toHaveLength(1);
    expect(wrapper.find("[data-wd-key='modal:settings']").exists()).toBe(true);
    expect(wrapper.find(".mut-app").attributes("data-map-view")).toBe("map");

    // `?` 仍可叠加打开快捷键帮助，Escape 一次关闭全部弹窗
    window.dispatchEvent(new KeyboardEvent("keyup", { key: "?" }));
    await wrapper.vm.$nextTick();
    expect(wrapper.find("[data-wd-key='modal:shortcuts']").exists()).toBe(true);
    window.dispatchEvent(new KeyboardEvent("keyup", { key: "Escape" }));
    await wrapper.vm.$nextTick();
    expect(wrapper.findAll(".mut-modal")).toHaveLength(0);
    history.replaceState(null, "", "/");
    wrapper.unmount();
  });

  it("被内部控件（如 CodeMirror 搜索面板）防止默认行为的 Escape 不关闭弹窗", async () => {
    const ctx = createCtx();
    const wrapper = mountApp(ctx);
    history.replaceState(null, "", "/");
    await wrapper.find("[data-wd-key='nav:code-editor']").trigger("click");
    expect(wrapper.find("[data-wd-key='modal:code-editor']").exists()).toBe(true);

    const handledKeydown = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    handledKeydown.preventDefault();
    window.dispatchEvent(handledKeydown);
    window.dispatchEvent(new KeyboardEvent("keyup", { key: "Escape" }));
    await wrapper.vm.$nextTick();
    expect(wrapper.find("[data-wd-key='modal:code-editor']").exists()).toBe(true);

    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
    window.dispatchEvent(new KeyboardEvent("keyup", { key: "Escape" }));
    await wrapper.vm.$nextTick();
    expect(wrapper.find("[data-wd-key='modal:code-editor']").exists()).toBe(false);
    history.replaceState(null, "", "/");
    wrapper.unmount();
  });

  it("Open 弹窗关闭重开后保留 URL，加载 URL 后保留，加载本地文件成功后清空", async () => {
    const ctx = createCtx();
    const wrapper = mountApp(ctx);
    history.replaceState(null, "", "/");

    await wrapper.find("[data-wd-key='nav:open']").trigger("click");
    const urlInput = () => wrapper.find("[data-wd-key='modal:open.url.input']");
    await urlInput().setValue("https://example.com/remember.json");
    await wrapper.find("[data-wd-key='modal:open'] .mut-modal__close").trigger("click");
    expect(wrapper.find("[data-wd-key='modal:open']").exists()).toBe(false);

    await wrapper.find("[data-wd-key='nav:open']").trigger("click");
    expect((urlInput().element as HTMLInputElement).value).toBe("https://example.com/remember.json");

    const style = createDemoStyle();
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => style })));
    await wrapper.find("[data-wd-key='modal:open.url.button']").trigger("click");
    await vi.waitFor(() => expect(wrapper.find("[data-wd-key='modal:open']").exists()).toBe(false));
    await wrapper.find("[data-wd-key='nav:open']").trigger("click");
    expect((urlInput().element as HTMLInputElement).value).toBe("https://example.com/remember.json");

    const file = new File([JSON.stringify(style)], "local.json", { type: "application/json" });
    const fileInput = wrapper.find("[data-wd-key='modal:open.file.input']");
    Object.defineProperty(fileInput.element, "files", { value: [file], configurable: true });
    await fileInput.trigger("change");
    await vi.waitFor(() => expect(wrapper.find("[data-wd-key='modal:open']").exists()).toBe(false));
    await wrapper.find("[data-wd-key='nav:open']").trigger("click");
    expect((urlInput().element as HTMLInputElement).value).toBe("");
    vi.unstubAllGlobals();
    history.replaceState(null, "", "/");
    wrapper.unmount();
  });

  it("m 快捷键优先聚焦可键盘交互的 OpenLayers 地图容器", async () => {
    const ctx = createCtx();
    const wrapper = mountApp(ctx);
    history.replaceState(null, "", "/");
    const container = document.createElement("div");
    container.className = "mut-map-preview__canvas";
    container.tabIndex = 0;
    document.body.appendChild(container);
    try {
      window.dispatchEvent(new KeyboardEvent("keyup", { key: "m" }));
      await wrapper.vm.$nextTick();
      expect(document.activeElement).toBe(container);
    } finally {
      container.remove();
      wrapper.unmount();
    }
  });

  it("m 快捷键在 OpenLayers viewport 不可聚焦时回退聚焦地图容器", async () => {
    const ctx = createCtx();
    const wrapper = mountApp(ctx);
    history.replaceState(null, "", "/");
    const olViewport = document.createElement("div");
    olViewport.className = "ol-viewport";
    olViewport.focus = vi.fn();
    const fallback = document.createElement("div");
    fallback.id = "skip-target-map";
    fallback.tabIndex = -1;
    document.body.appendChild(olViewport);
    document.body.appendChild(fallback);
    try {
      window.dispatchEvent(new KeyboardEvent("keyup", { key: "m" }));
      await wrapper.vm.$nextTick();
      expect(olViewport.focus).toHaveBeenCalled();
      expect(document.activeElement).toBe(fallback);
    } finally {
      olViewport.remove();
      fallback.remove();
      wrapper.unmount();
    }
  });
});