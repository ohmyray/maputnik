import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import ZoomFunctionPanel from "./ZoomFunctionPanel.vue";
import type { ZoomFunctionValue } from "@maputnik/core";

const fieldSpec = {
  type: "number",
  "property-type": "data-driven",
  default: 1,
  expression: { interpolated: true, parameters: ["zoom", "feature"] },
};

const zoomValue: ZoomFunctionValue = {
  base: 1.5,
  stops: [
    [0, 1],
    [10, 5],
  ],
};

function mountPanel(modelValue: ZoomFunctionValue = zoomValue) {
  return mount(ZoomFunctionPanel, {
    props: { fieldName: "fill-opacity", fieldType: "paint", fieldSpec, modelValue },
  });
}

describe("ZoomFunctionPanel", () => {
  it("渲染函数类型下拉、base 与停靠点行", () => {
    const wrapper = mountPanel();
    expect(wrapper.find("legend").text()).toBe("不透明度");
    const typeBlock = wrapper.find("[data-wd-key='function-type']");
    expect(typeBlock.element.tagName).toBe("DIV");
    expect(typeBlock.find("select").attributes("data-wd-key")).toBeUndefined();
    expect(typeBlock.find("select").attributes("title")).toBe("选择数据尺度的类型（默认为“分类”）。");
    const typeOptions = typeBlock.find("select").findAll("option");
    expect(typeOptions.map(o => o.element.value)).toEqual(["interpolate", "categorical", "interval", "exponential", "identity"]);
    expect(typeOptions.map(o => o.text())).toEqual(["插值", "分类", "区间", "指数", "恒等"]);

    expect(wrapper.find("[data-wd-key='function-base'] [data-wd-key='spec-field:base']").exists()).toBe(true);
    expect(wrapper.find("[data-wd-key='function-base'] input").attributes("data-wd-key")).toBe("spec-field-input:base");
    const baseInput = wrapper.find("[data-wd-key='function-base'] input");
    expect((baseInput.element as HTMLInputElement).value).toBe("1.5");

    const rows = wrapper.findAll(".mut-stops-table tbody tr");
    expect(rows).toHaveLength(2);
    expect((rows[0].find(".mut-number-input").element as HTMLInputElement).value).toBe("0");
    expect((rows[1].find(".mut-number-input").element as HTMLInputElement).value).toBe("10");
  });

  it("修改 base、zoom 与输出值会生成新的 zoom 函数", async () => {
    const wrapper = mountPanel();
    await wrapper.find("[data-wd-key='function-base'] input").setValue("2");
    expect(wrapper.emitted("update:modelValue")![0]).toEqual([{ base: 2, stops: [[0, 1], [10, 5]] }]);

    const firstRow = wrapper.findAll(".mut-stops-table tbody tr")[0];
    await firstRow.find(".mut-number-input").setValue("3");
    expect(wrapper.emitted("update:modelValue")![1]).toEqual([{ base: 1.5, stops: [[3, 1], [10, 5]] }]);

    const secondRow = wrapper.findAll(".mut-stops-table tbody tr")[1];
    await secondRow.find(".mut-number-input").setValue("8");
    expect(wrapper.emitted("update:modelValue")![2]).toEqual([{ base: 1.5, stops: [[0, 1], [8, 5]] }]);
  });

  it("清空 base 会移除 base 字段，清空 zoom 不派发更新并在失焦后恢复原值", async () => {
    const wrapper = mountPanel();
    await wrapper.find("[data-wd-key='function-base'] input").setValue("");
    expect(wrapper.emitted("update:modelValue")![0]).toEqual([{ stops: [[0, 1], [10, 5]] }]);

    const zoomInput = wrapper.findAll(".mut-stops-table tbody tr")[0].find(".mut-number-input");
    await zoomInput.trigger("focus");
    await zoomInput.setValue("");
    // 清空 zoom 只保留输入框草稿，不生成 [undefined, output] 破坏 zoom 函数形态
    expect(wrapper.emitted("update:modelValue")).toHaveLength(1);
    expect((zoomInput.element as HTMLInputElement).value).toBe("");
    await zoomInput.trigger("blur");
    expect((zoomInput.element as HTMLInputElement).value).toBe("0");
    expect(wrapper.emitted("update:modelValue")).toHaveLength(1);
  });

  it("修改 zoom 触发重排时稳定 key 跟随停靠点，聚焦输入值不会串行", async () => {
    const wrapper = mountPanel();
    const zoomInput = wrapper.findAll(".mut-stops-table tbody tr")[0].find(".mut-number-input");
    await zoomInput.trigger("focus");
    await zoomInput.setValue("12");
    const emitted = wrapper.emitted("update:modelValue")![0][0] as ZoomFunctionValue;
    expect(emitted.stops).toEqual([[10, 5], [12, 1]]);

    await wrapper.setProps({ modelValue: emitted });
    const rows = wrapper.findAll(".mut-stops-table tbody tr");
    expect(rows.map(row => row.findAll("input").map(input => (input.element as HTMLInputElement).value)))
      .toEqual([["10", "5"], ["12", "1"]]);
  });

  it("添加停靠点、删除停靠点（只剩一个时退化为输出值）", async () => {
    const wrapper = mountPanel();
    const addButton = wrapper.findAll(".mut-function__toolbox .mut-btn")[0];
    expect(addButton.find("[data-icon='plus']").exists()).toBe(true);
    expect(wrapper.findAll(".mut-stops-table tbody tr")[0].find("button [data-icon='x']").exists()).toBe(true);
    await addButton.trigger("click");
    expect(wrapper.emitted("update:modelValue")![0]).toEqual([{ base: 1.5, stops: [[0, 1], [10, 5], [11, 5]] }]);

    const rows = wrapper.findAll(".mut-stops-table tbody tr");
    await rows[0].find("button").trigger("click");
    // 删除后只剩一个停靠点：按 core 规则退化为该停靠点的输出值
    expect(wrapper.emitted("update:modelValue")![1]).toEqual([5]);

    const single = mountPanel({ stops: [[0, 1], [10, 5]] });
    await single.findAll(".mut-stops-table tbody tr")[1].find("button").trigger("click");
    expect(single.emitted("update:modelValue")![0]).toEqual([1]);
  });

  it("切换为非 interpolate 函数类型时派发 convert-to-data", async () => {
    const wrapper = mountPanel();
    await wrapper.find("[data-wd-key='function-type'] select").setValue("categorical");
    expect(wrapper.emitted("convert-to-data")).toEqual([["categorical"]]);
    expect(wrapper.emitted("update:modelValue")).toBeUndefined();
  });

  it("点击转换为表达式派发 convert-to-expression", async () => {
    const wrapper = mountPanel();
    await wrapper.find("[data-wd-key='convert-to-expression']").trigger("click");
    expect(wrapper.emitted("convert-to-expression")).toHaveLength(1);
  });
});