import { describe, expect, it } from "vitest";
import FieldFunction from "./FieldFunction.vue";
import { getFieldSpec, styleSpec } from "@maputnik/core";
import { createTestContext, mountWithCordis } from "../test-utils";

const colorSpec = getFieldSpec(styleSpec, "fill", "fill-color");
const JsonCodeEditorStub = { name: "JsonCodeEditor", props: ["modelValue", "lintType", "fieldSpec"], template: "<div class='json-editor-stub' />" };

function mountField(modelValue: unknown, props: Record<string, unknown> = {}) {
  return mountWithCordis(FieldFunction, createTestContext(), {
    props: {
      fieldName: "fill-color",
      fieldType: "paint",
      fieldSpec: colorSpec,
      modelValue,
      errors: {},
      ...props,
    },
    stubs: { JsonCodeEditor: JsonCodeEditorStub },
  });
}

describe("FieldFunction", () => {
  it("字面量值渲染对应类型输入控件，并标出 is-modified", () => {
    const wrapper = mountField("#ff0000");
    expect(wrapper.classes()).toContain("is-modified");
    expect(wrapper.find("[data-wd-key='spec-field-container:fill-color']").exists()).toBe(true);
    expect((wrapper.find("input[type='text']").element as HTMLInputElement).value).toBe("#ff0000");

    const pristine = mountField(colorSpec.default);
    expect(pristine.classes()).not.toContain("is-modified");
  });

  it("在字面量上点击转换按钮：表达式 / zoom 函数 / 数据函数", async () => {
    const wrapper = mountField("#ff0000");
    const buttons = wrapper.findAll(".mut-fn-buttons button");
    expect(buttons).toHaveLength(3);

    await wrapper.find("[data-wd-key='convert-to-expression']").trigger("click");
    expect(wrapper.emitted("update:modelValue")![0]).toEqual([["literal", "#ff0000"]]);

    await wrapper.find("[data-wd-key='convert-to-zoom-function']").trigger("click");
    expect(wrapper.emitted("update:modelValue")![1]).toEqual([{
      stops: [[6, "#ff0000"], [10, "#ff0000"]],
    }]);

    await wrapper.find("[data-wd-key='convert-to-data-function']").trigger("click");
    expect(wrapper.emitted("update:modelValue")![2]).toEqual([{
      property: "",
      type: "exponential",
      stops: [
        [{ zoom: 6, value: 0 }, "#ff0000"],
        [{ zoom: 10, value: 0 }, "#ff0000"],
      ],
    }]);
  });

  it("无默认值属性转表达式使用类型安全的 literal 占位，撤销可正常恢复字面量", async () => {
    const sortKeySpec = getFieldSpec(styleSpec, "fill", "fill-sort-key");
    const wrapper = mountField(undefined, { fieldName: "fill-sort-key", fieldSpec: sortKeySpec });
    expect(sortKeySpec.default).toBeUndefined();

    await wrapper.find("[data-wd-key='convert-to-expression']").trigger("click");
    expect(wrapper.emitted("update:modelValue")![0]).toEqual([["literal", 0]]);

    await wrapper.setProps({ modelValue: ["literal", 0] });
    await wrapper.find("[data-wd-key='undo-expression']").trigger("click");
    expect(wrapper.emitted("update:modelValue")![1]).toEqual([0]);
  });

  it("无默认值属性的 literal 表达式撤销允许还原为 undefined", async () => {
    const sortKeySpec = getFieldSpec(styleSpec, "fill", "fill-sort-key");
    const wrapper = mountField(["literal", undefined], { fieldName: "fill-sort-key", fieldSpec: sortKeySpec });
    await wrapper.find("[data-wd-key='undo-expression']").trigger("click");
    expect(wrapper.emitted("update:modelValue")![0]).toEqual([undefined]);
  });

  it("支持 elevation 参数的属性展示高程函数按钮并生成 elevation 表达式", async () => {
    const elevationSpec = {
      type: "color",
      default: "black",
      "property-type": "data-driven",
      expression: { interpolated: true, parameters: ["elevation"] },
    };
    const wrapper = mountField("red", { fieldSpec: elevationSpec });
    const button = wrapper.find("[data-wd-key='make-elevation-function']");
    expect(button.exists()).toBe(true);
    await button.trigger("click");
    expect(wrapper.emitted("update:modelValue")![0]).toEqual([[
      "interpolate",
      ["linear"],
      ["elevation"],
      0,
      "black",
      2000,
      "white",
    ]]);
  });

  it("zoom 函数值渲染 ZoomFunctionPanel，并支持转数据函数 / 转表达式", async () => {
    const zoomValue = { stops: [[6, "#ff0000"], [10, "#0000ff"]] };
    const wrapper = mountField(zoomValue);
    expect(wrapper.find(".mut-function").exists()).toBe(true);
    expect(wrapper.find("[data-wd-key='function-type']").exists()).toBe(true);
    expect(wrapper.find("[data-wd-key='convert-to-data-function']").exists()).toBe(false);

    await wrapper.find("[data-wd-key='function-type'] select").setValue("categorical");
    // 下拉选择的函数类型必须生效，而不是总是回退到规范默认类型 exponential
    expect(wrapper.emitted("update:modelValue")![0]).toEqual([{
      type: "categorical",
      property: "",
      stops: [
        [{ zoom: 6, value: "" }, "#ff0000"],
        [{ zoom: 10, value: "" }, "#0000ff"],
      ],
    }]);

    await wrapper.find("[data-wd-key='function-type'] select").setValue("identity");
    expect(wrapper.emitted("update:modelValue")![1]).toEqual([{ type: "identity", property: "" }]);

    await wrapper.find("[data-wd-key='convert-to-expression']").trigger("click");
    const expression = wrapper.emitted("update:modelValue")![2][0] as any[];
    expect(expression[0]).toBe("interpolate");
    expect(expression).toContainEqual(["zoom"]);
  });

  it("数据函数值渲染 DataFunctionPanel，并支持转表达式", async () => {
    const dataValue = {
      type: "categorical",
      property: "kind",
      default: "#ff0000",
      stops: [
        [{ zoom: 0, value: "a" }, "#ff0000"],
        [{ zoom: 10, value: "b" }, "#00ff00"],
      ],
    };
    const wrapper = mountField(dataValue);
    expect((wrapper.find("[data-wd-key='function-type'] select").element as HTMLSelectElement).value).toBe("categorical");

    await wrapper.find("[data-wd-key='function-property'] input").setValue("level");
    expect(wrapper.emitted("update:modelValue")![0]).toEqual([{ ...dataValue, property: "level" }]);

    await wrapper.find("[data-wd-key='convert-to-expression']").trigger("click");
    const expression = wrapper.emitted("update:modelValue")![1][0] as any[];
    expect(expression[0]).toBe("interpolate");
  });

  it("zoom / 数据函数面板内联展示保留子路径的字段校验错误", () => {
    const errors = { "paint.fill-color": { message: "stops[0][0]: number expected, string found" } };
    const zoomWrapper = mountField({ stops: [[6, "#ff0000"], [10, "#0000ff"]] }, { errors });
    expect(zoomWrapper.find(".mut-function__error").text()).toBe("stops[0][0]: 需要数字，实际为字符串");

    const dataValue = {
      type: "exponential",
      property: "kind",
      default: "#ff0000",
      stops: [
        [{ zoom: 0, value: 0 }, "#ff0000"],
        [{ zoom: 10, value: 1 }, "#0000ff"],
      ],
    };
    const dataWrapper = mountField(dataValue, { errors });
    expect(dataWrapper.find(".mut-function__error").text()).toBe("stops[0][0]: 需要数字，实际为字符串");
  });

  it("表达式值渲染 ExpressionProperty：撤销（get → identity）与删除（回退默认值）", async () => {
    const wrapper = mountField(["get", "kind"]);
    expect(wrapper.find(".json-editor-stub").exists()).toBe(true);

    await wrapper.find("[data-wd-key='undo-expression']").trigger("click");
    expect(wrapper.emitted("update:modelValue")![0]).toEqual([{ type: "identity", property: "kind" }]);

    await wrapper.find("[data-wd-key='delete-expression']").trigger("click");
    expect(wrapper.emitted("update:modelValue")![1]).toEqual([colorSpec.default]);
  });

  it("表达式编辑器聚焦期间保持表达式模式，失焦后按最新值重新分派", async () => {
    const wrapper = mountField(["get", "kind"]);
    wrapper.findComponent(JsonCodeEditorStub).vm.$emit("focus");
    await wrapper.setProps({ modelValue: "#00ff00" });
    expect(wrapper.find(".json-editor-stub").exists()).toBe(true);

    wrapper.findComponent(JsonCodeEditorStub).vm.$emit("blur");
    await wrapper.vm.$nextTick();
    expect(wrapper.find(".json-editor-stub").exists()).toBe(false);
    expect((wrapper.find("input[type='text']").element as HTMLInputElement).value).toBe("#00ff00");
  });

  it("展示来自 errors[fieldType.fieldName] 的错误信息", () => {
    const wrapper = mountField("#ff0000", {
      errors: { "paint.fill-color": { message: "color is invalid" } },
    });
    expect(wrapper.find(".mut-field__error").text()).toBe("color is invalid");
  });
});