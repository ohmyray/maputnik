import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import FunctionButtons from "./FunctionButtons.vue";

describe("FunctionButtons", () => {
  it("支持 zoom 且数据驱动时展示表达式 / 数据函数 / zoom 三个按钮", () => {
    const wrapper = mount(FunctionButtons, {
      props: {
        fieldSpec: {
          type: "number",
          "property-type": "data-driven",
          expression: { interpolated: true, parameters: ["zoom", "feature"] },
        },
      },
    });
    expect(wrapper.findAll("button")).toHaveLength(3);
    expect(wrapper.find("[data-wd-key='convert-to-expression']").exists()).toBe(true);
    expect(wrapper.find("[data-wd-key='convert-to-data-function']").exists()).toBe(true);
    expect(wrapper.find("[data-wd-key='convert-to-zoom-function']").exists()).toBe(true);
  });

  it("非 data-driven 时隐藏数据函数按钮", () => {
    const wrapper = mount(FunctionButtons, {
      props: {
        fieldSpec: {
          type: "string",
          "property-type": "data-constant",
          expression: { interpolated: true, parameters: ["zoom"] },
        },
      },
    });
    expect(wrapper.find("[data-wd-key='convert-to-data-function']").exists()).toBe(false);
    expect(wrapper.find("[data-wd-key='convert-to-zoom-function']").exists()).toBe(true);
    expect(wrapper.find("[data-wd-key='convert-to-expression']").exists()).toBe(true);
  });

  it("支持 elevation 且不支持 zoom 时只展示高程函数按钮", () => {
    const wrapper = mount(FunctionButtons, {
      props: {
        fieldSpec: {
          type: "number",
          "property-type": "data-driven",
          expression: { interpolated: true, parameters: ["elevation", "feature"] },
        },
      },
    });
    const buttons = wrapper.findAll("button");
    expect(buttons).toHaveLength(1);
    expect(wrapper.find("[data-wd-key='make-elevation-function']").exists()).toBe(true);
  });

  it("既不支持 zoom 也不支持 elevation 时不渲染任何按钮", () => {
    const wrapper = mount(FunctionButtons, {
      props: { fieldSpec: { type: "string", expression: { parameters: [] } } },
    });
    expect(wrapper.find(".mut-fn-buttons").exists()).toBe(false);
  });

  it("点击按钮分别派发 zoom / data / expression / elevation 事件", async () => {
    const zoom = mount(FunctionButtons, {
      props: {
        fieldSpec: {
          "property-type": "data-driven",
          expression: { parameters: ["zoom", "feature"] },
        },
      },
    });
    await zoom.find("[data-wd-key='convert-to-expression']").trigger("click");
    await zoom.find("[data-wd-key='convert-to-data-function']").trigger("click");
    await zoom.find("[data-wd-key='convert-to-zoom-function']").trigger("click");
    expect(zoom.emitted("expression")).toHaveLength(1);
    expect(zoom.emitted("data")).toHaveLength(1);
    expect(zoom.emitted("zoom")).toHaveLength(1);

    const elevation = mount(FunctionButtons, {
      props: { fieldSpec: { expression: { parameters: ["elevation"] } } },
    });
    await elevation.find("[data-wd-key='make-elevation-function']").trigger("click");
    expect(elevation.emitted("elevation")).toHaveLength(1);
  });
});