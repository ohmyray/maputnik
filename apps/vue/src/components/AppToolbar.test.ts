// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { Context } from "cordis";
import { SpecService, StyleService } from "@maputnik/cordis";
import { UiService, vueCordisPlugin } from "@maputnik/vue-ui";
import AppToolbar from "./AppToolbar.vue";
import { createDemoStyle } from "../demo-style";

function createCtx() {
  const ctx = new Context();
  ctx.plugin(SpecService);
  ctx.plugin(StyleService, { initialStyle: createDemoStyle() });
  ctx.plugin(UiService);
  return ctx;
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
    expect(wrapper.find("[data-wd-key='toolbar-validation']").text()).toBe("✓ 校验通过");
    expect((wrapper.find("[data-wd-key='toolbar-undo']").element as HTMLButtonElement).disabled).toBe(true);
    expect((wrapper.find("[data-wd-key='toolbar-redo']").element as HTMLButtonElement).disabled).toBe(true);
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

  it("包含语言选择器与键盘跳转链接", async () => {
    const wrapper = mountToolbar();
    const lang = wrapper.find("[data-wd-key='maputnik-lang-select']");
    expect(wrapper.find("[data-wd-key='nav:language']").exists()).toBe(true);
    expect(lang.exists()).toBe(true);
    expect(lang.findAll("option")).toHaveLength(1);
    expect((lang.element as HTMLSelectElement).value).toBe("zh");
    expect(wrapper.find("[data-wd-key='root:skip:layer-list']").exists()).toBe(true);
    expect(wrapper.find("[data-wd-key='root:skip:layer-editor']").exists()).toBe(true);
    expect(wrapper.find("[data-wd-key='root:skip:map-view']").exists()).toBe(true);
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
    expect(toast.classes()).toContain("is-error");
  });
});