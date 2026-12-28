// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import { defineComponent } from "vue";
import { Context } from "cordis";
import { SpecService, StyleService } from "@maputnik/cordis";
import { UiService, layerEditorPlugin, layerListPlugin, vueCordisPlugin } from "@maputnik/vue-ui";
import App from "./App.vue";
import { createDemoStyle } from "./demo-style";

const RightDummy = defineComponent({ template: "<div class='right-dummy'>地图占位</div>" });

function createCtx() {
  const ctx = new Context();
  ctx.plugin(SpecService);
  ctx.plugin(StyleService, { initialStyle: createDemoStyle() });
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
  it("按 ui 服务注册的面板渲染左 / 中 / 右区域", () => {
    const wrapper = mountApp();
    const panels = wrapper.findAll("[data-panel-id]").map(node => node.attributes("data-panel-id"));
    expect(panels).toEqual(["layers", "layer-editor", "right-dummy"]);
    expect(wrapper.find(".right-dummy").text()).toBe("地图占位");
    expect(wrapper.find("[data-wd-key='validation-status']").text()).toContain("样式校验通过");
  });

  it("校验错误展示在底部状态栏，点击错误项定位到对应图层", async () => {
    const ctx = createCtx();
    const wrapper = mountApp(ctx);
    ctx.style.changeLayerProperty(1, "paint", "fill-color", "not-a-color");
    await wrapper.vm.$nextTick();

    const status = wrapper.find("[data-wd-key='validation-status']");
    expect(status.text()).toContain("校验错误");
    const items = wrapper.findAll(".mut-app__error-item");
    expect(items.length).toBeGreaterThan(0);
    expect(items[0].text()).toContain("water");

    expect(ctx.style.selectedLayerIndex).toBe(0);
    await items[0].trigger("click");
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
});