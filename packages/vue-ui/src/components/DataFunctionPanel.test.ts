import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import DataFunctionPanel from "./DataFunctionPanel.vue";
import { getFieldSpec, styleSpec } from "@maputnik/core";
import type { DataFunctionValue } from "@maputnik/core";

const colorSpec = getFieldSpec(styleSpec, "fill", "fill-color");

const categoricalValue = {
  type: "categorical",
  property: "kind",
  default: "#ff0000",
  stops: [
    [{ zoom: 0, value: "a" }, "#ff0000"],
    [{ zoom: 10, value: "b" }, "#00ff00"],
  ],
} as DataFunctionValue;

function mountPanel(modelValue: DataFunctionValue = categoricalValue, fieldSpec: any = colorSpec) {
  return mount(DataFunctionPanel, {
    props: { fieldName: "fill-color", fieldType: "paint", fieldSpec, modelValue },
  });
}

describe("DataFunctionPanel", () => {
  it("渲染函数类型、base、property、default 与停靠点表格", () => {
    const wrapper = mountPanel();
    const typeBlock = wrapper.find("[data-wd-key='function-type']");
    expect(typeBlock.element.tagName).toBe("DIV");
    expect(typeBlock.find("select").attributes("data-wd-key")).toBeUndefined();
    const typeOptions = typeBlock.find("select").findAll("option");
    expect(typeOptions.map(o => o.element.value)).toEqual(["interpolate", "categorical", "interval", "exponential", "identity"]);
    expect(typeOptions.map(o => o.text())).toEqual(["插值", "分类", "区间", "指数", "恒等"]);
    expect((typeBlock.find("select").element as HTMLSelectElement).value).toBe("categorical");
    // 未设置 base 时输入框为空，placeholder 提示规范默认值
    const baseInput = wrapper.find("[data-wd-key='function-base'] input");
    expect((baseInput.element as HTMLInputElement).value).toBe("");
    expect(baseInput.attributes("placeholder")).toBe("1");
    expect(wrapper.find("[data-wd-key='function-base'] [data-wd-key='spec-field:base']").exists()).toBe(true);
    expect(wrapper.find("[data-wd-key='function-base'] input").attributes("data-wd-key")).toBe("spec-field-input:base");
    expect((wrapper.find("[data-wd-key='function-property']").find("input").element as HTMLInputElement).value).toBe("kind");
    expect(wrapper.find("[data-wd-key='function-property'] input").attributes("data-wd-key")).toBeUndefined();
    expect(wrapper.find("[data-wd-key='function-default'] [data-wd-key='spec-field:fill-color']").exists()).toBe(true);
    expect(wrapper.find("[data-wd-key='function-default'] input").attributes("data-wd-key")).toBe("spec-field-input:fill-color");

    const rows = wrapper.findAll(".mut-stops-table tbody tr");
    expect(rows).toHaveLength(2);
    const firstInputs = rows[0].findAll("input");
    expect((firstInputs[0].element as HTMLInputElement).value).toBe("0");
    expect((firstInputs[1].element as HTMLInputElement).value).toBe("a");
    expect((firstInputs[2].element as HTMLInputElement).value).toBe("#ff0000");
  });

  it("切换为 interpolate 时转换为 zoom 函数，其它类型调用 changeDataFunctionType", async () => {
    const wrapper = mountPanel();
    const select = wrapper.find("[data-wd-key='function-type'] select");

    await select.setValue("interpolate");
    expect(wrapper.emitted("update:modelValue")![0]).toEqual([{
      stops: [[0, "#ff0000"], [10, "#00ff00"]],
    }]);

    // 其它类型仅切换 type（保留原有 property / stops，由 core 的 changeDataFunctionType 规整）
    await select.setValue("interval");
    expect(wrapper.emitted("update:modelValue")![1]).toEqual([{ ...categoricalValue, type: "interval" }]);
  });

  it("提供 source 属性候选时 property 使用自动补全并实时提交", async () => {
    const wrapper = mount(DataFunctionPanel, {
      props: {
        fieldName: "fill-color",
        fieldType: "paint",
        fieldSpec: colorSpec,
        modelValue: categoricalValue,
        propertyOptions: ["kind", "class", "name"],
      },
    });
    const input = wrapper.find("[data-wd-key='function-property'] input");
    expect(input.attributes("role")).toBe("combobox");
    await input.trigger("focus");
    const options = wrapper.findAll("[data-wd-key='function-property'] .maputnik-autocomplete-menu-item");
    expect(options.map(option => option.text())).toEqual(["kind"]);
    await input.setValue("");
    const allOptions = wrapper.findAll("[data-wd-key='function-property'] .maputnik-autocomplete-menu-item");
    expect(allOptions.map(option => option.text())).toEqual(["kind", "class", "name"]);
    await allOptions[1].trigger("mousedown");
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual([{ ...categoricalValue, property: "class" }]);
  });

  it("修改 base、property 与 default", async () => {
    const wrapper = mountPanel();
    await wrapper.find("[data-wd-key='function-base'] input").setValue("2.5");
    expect(wrapper.emitted("update:modelValue")![0]).toEqual([{ ...categoricalValue, base: 2.5 }]);

    await wrapper.find("[data-wd-key='function-property'] input").setValue("level");
    expect(wrapper.emitted("update:modelValue")![1]).toEqual([{ ...categoricalValue, property: "level" }]);

    const defaultText = wrapper.find("[data-wd-key='function-default'] input[type='text']");
    await defaultText.setValue("#123456");
    expect(wrapper.emitted("update:modelValue")![2]).toEqual([{ ...categoricalValue, default: "#123456" }]);
  });

  it("修改 zoom 触发重排时稳定 key 跟随停靠点，输入值/输出值不会串行", async () => {
    const wrapper = mountPanel();
    const zoomInput = wrapper.findAll(".mut-stops-table tbody tr")[0].find(".mut-number-input");
    await zoomInput.trigger("focus");
    await zoomInput.setValue("12");
    const emitted = wrapper.emitted("update:modelValue")![0][0] as DataFunctionValue;
    expect(emitted.stops).toEqual([
      [{ zoom: 10, value: "b" }, "#00ff00"],
      [{ zoom: 12, value: "a" }, "#ff0000"],
    ]);

    await wrapper.setProps({ modelValue: emitted });
    const rows = wrapper.findAll(".mut-stops-table tbody tr");
    expect(rows.map(row => row.findAll("input").map(input => (input.element as HTMLInputElement).value)))
      .toEqual([["10", "b", "#00ff00"], ["12", "a", "#ff0000"]]);
  });

  it("清空停靠点 zoom 不派发更新并在失焦后恢复原值", async () => {
    const wrapper = mountPanel();
    const zoomInput = wrapper.findAll(".mut-stops-table tbody tr")[1].find(".mut-number-input");
    await zoomInput.trigger("focus");
    await zoomInput.setValue("");
    expect(wrapper.emitted("update:modelValue")).toBeUndefined();
    expect((zoomInput.element as HTMLInputElement).value).toBe("");
    await zoomInput.trigger("blur");
    expect((zoomInput.element as HTMLInputElement).value).toBe("10");
    expect(wrapper.emitted("update:modelValue")).toBeUndefined();
  });

  it("停靠点：修改 zoom、输入值、输出值，添加与删除", async () => {
    const wrapper = mountPanel();

    const rows = wrapper.findAll(".mut-stops-table tbody tr");
    await rows[0].findAll("input")[0].setValue("4");
    expect(wrapper.emitted("update:modelValue")![0]).toEqual([{
      ...categoricalValue,
      stops: [
        [{ zoom: 4, value: "a" }, "#ff0000"],
        [{ zoom: 10, value: "b" }, "#00ff00"],
      ],
    }]);

    const rows2 = wrapper.findAll(".mut-stops-table tbody tr");
    await rows2[0].findAll("input")[1].setValue("alpha");
    expect(wrapper.emitted("update:modelValue")![1]).toEqual([{
      ...categoricalValue,
      stops: [
        [{ zoom: 0, value: "alpha" }, "#ff0000"],
        [{ zoom: 10, value: "b" }, "#00ff00"],
      ],
    }]);

    const rows3 = wrapper.findAll(".mut-stops-table tbody tr");
    await rows3[1].find(".mut-color-input__text").setValue("#0000ff");
    expect(wrapper.emitted("update:modelValue")![2]).toEqual([{
      ...categoricalValue,
      stops: [
        [{ zoom: 0, value: "a" }, "#ff0000"],
        [{ zoom: 10, value: "b" }, "#0000ff"],
      ],
    }]);

    expect(wrapper.findAll(".mut-function__toolbox .mut-btn")[0].find("[data-icon='plus']").exists()).toBe(true);
    expect(wrapper.findAll(".mut-stops-table tbody tr")[0].find("button [data-icon='x']").exists()).toBe(true);
    await wrapper.findAll(".mut-function__toolbox .mut-btn")[0].trigger("click");
    expect(wrapper.emitted("update:modelValue")![3]).toEqual([{
      ...categoricalValue,
      stops: [
        [{ zoom: 0, value: "a" }, "#ff0000"],
        [{ zoom: 10, value: "b" }, "#00ff00"],
        [{ zoom: 11, value: "b" }, "#00ff00"],
      ],
    }]);

    await wrapper.findAll(".mut-stops-table tbody tr")[0].find("button").trigger("click");
    // 删除后只剩一个停靠点：按 core 规则退化为该停靠点的输出值
    expect(wrapper.emitted("update:modelValue")![4]).toEqual(["#00ff00"]);
  });

  it("非 categorical 类型的输入值按数字处理", async () => {
    const numericSpec = getFieldSpec(styleSpec, "fill", "fill-opacity");
    const value = {
      type: "interval",
      property: "rank",
      stops: [
        [{ zoom: 0, value: 1 }, 0.2],
        [{ zoom: 10, value: 5 }, 1],
      ],
    } as DataFunctionValue;
    const wrapper = mountPanel(value, numericSpec);
    const rows = wrapper.findAll(".mut-stops-table tbody tr");
    const valueInput = rows[0].findAll("input")[1];
    expect(valueInput.classes()).toContain("mut-number-input");
    expect(valueInput.attributes("type")).toBe("text");
    await valueInput.setValue("7");
    expect(wrapper.emitted("update:modelValue")![0]).toEqual([{
      ...value,
      stops: [
        [{ zoom: 0, value: 7 }, 0.2],
        [{ zoom: 10, value: 5 }, 1],
      ],
    }]);
  });

  it("identity 类型只保留 property，不显示 base / default / 停靠点", async () => {
    const wrapper = mountPanel({ type: "identity", property: "kind" } as DataFunctionValue);
    expect(wrapper.find("[data-wd-key='function-base']").exists()).toBe(false);
    expect(wrapper.find("[data-wd-key='function-default']").exists()).toBe(false);
    expect(wrapper.find(".mut-stops-table").exists()).toBe(false);
    expect((wrapper.find("[data-wd-key='function-property']").find("input").element as HTMLInputElement).value).toBe("kind");
    const toolboxButtons = wrapper.findAll(".mut-function__toolbox .mut-btn");
    expect(toolboxButtons).toHaveLength(1);
    expect(toolboxButtons[0].attributes("data-wd-key")).toBe("convert-to-expression");
  });

  it("畸形数据函数：属性、停靠点 zoom 与分类输入值、字符串输出不显示 [object Object]，编辑后写回合法值", async () => {
    const malformed = {
      type: "categorical",
      property: { x: 1 },
      default: { x: 1 },
      stops: [
        [{ zoom: { x: 1 }, value: { x: 1 } }, { x: 1 }],
        [{ zoom: 0, value: "b" }, "#00ff00"],
      ],
    } as any;
    const wrapper = mountPanel(malformed, colorSpec);
    const values = wrapper.findAll("input").map(input => (input.element as HTMLInputElement).value);
    expect(values).not.toContain("[object Object]");
    expect(values.some(value => value.includes("[object Object]"))).toBe(false);
    const property = wrapper.find("[data-wd-key='function-property'] input");
    expect((property.element as HTMLInputElement).value).toBe("");
    expect(wrapper.findAll(".mut-stops-table tbody tr")[0].findAll("input").map(input => (input.element as HTMLInputElement).value))
      .toEqual(["", "", ""]);
    await property.setValue("kind");
    expect((wrapper.emitted("update:modelValue")!.at(-1)![0] as any).property).toBe("kind");
    wrapper.unmount();

    const zoomWrapper = mountPanel({
      type: "categorical",
      property: "kind",
      default: "#000000",
      stops: [
        [{ zoom: { x: 1 }, value: "a" }, "#000000"],
        [{ zoom: 0, value: "b" }, "#ffffff"],
      ],
    } as any, colorSpec);
    const zoomInput = zoomWrapper.findAll(".mut-stops-table tbody tr")[0].find(".mut-number-input");
    expect((zoomInput.element as HTMLInputElement).value).toBe("");
    await zoomInput.setValue("2");
    const zoomEmitted = zoomWrapper.emitted("update:modelValue")!.at(-1)![0] as any;
    expect(zoomEmitted.stops.find((stop: any) => stop[0].value === "a")[0].zoom).toBe(2);
    zoomWrapper.unmount();

    const inputWrapper = mountPanel({
      type: "categorical",
      property: "kind",
      default: "#000000",
      stops: [
        [{ zoom: 0, value: { x: 1 } }, "#000000"],
        [{ zoom: 0, value: "b" }, "#ffffff"],
      ],
    } as any, colorSpec);
    const categoricalInput = inputWrapper.findAll(".mut-stops-table tbody tr")[0].findAll("input")[1];
    expect((categoricalInput.element as HTMLInputElement).value).toBe("");
    await categoricalInput.setValue("alpha");
    const inputEmitted = inputWrapper.emitted("update:modelValue")!.at(-1)![0] as any;
    expect(inputEmitted.stops.find((stop: any) => stop[1] === "#000000")[0].value).toBe("alpha");
    inputWrapper.unmount();

    const stringSpec = getFieldSpec(styleSpec, "symbol", "text-field");
    const stringWrapper = mountPanel({
      type: "categorical",
      property: "kind",
      default: { x: 1 },
      stops: [
        [{ zoom: 0, value: "a" }, 42],
        [{ zoom: 0, value: "b" }, { x: 1 }],
      ],
    } as any, stringSpec);
    const stringValues = stringWrapper.findAll("input").map(input => (input.element as HTMLInputElement).value);
    expect(stringValues.some(value => value.includes("[object Object]"))).toBe(false);
    const stringRows = stringWrapper.findAll(".mut-stops-table tbody tr");
    expect((stringRows[0].findAll("input")[2].element as HTMLInputElement).value).toBe("");
    expect((stringRows[1].findAll("input")[2].element as HTMLInputElement).value).toBe("");
    stringWrapper.unmount();
  });

  it("identity 数据函数携带畸形 stops / property 时不渲染停靠点表格或 [object Object]", () => {
    const wrapper = mountPanel({ type: "identity", property: { x: 1 }, stops: "bad" } as any);
    expect(wrapper.find(".mut-stops-table").exists()).toBe(false);
    expect((wrapper.find("[data-wd-key='function-property'] input").element as HTMLInputElement).value).toBe("");
    const values = wrapper.findAll("input").map(input => (input.element as HTMLInputElement).value);
    expect(values.some(value => value.includes("[object Object]"))).toBe(false);
  });

  it("点击转换为表达式派发 convert-to-expression", async () => {
    const wrapper = mountPanel();
    await wrapper.find("[data-wd-key='convert-to-expression']").trigger("click");
    expect(wrapper.emitted("convert-to-expression")).toHaveLength(1);
  });
});