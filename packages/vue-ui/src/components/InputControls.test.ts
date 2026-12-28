import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import ArrayInput from "./ArrayInput.vue";
import DynamicArrayInput from "./DynamicArrayInput.vue";
import VariableAnchorOffsetCollectionInput from "./VariableAnchorOffsetCollectionInput.vue";
import AutocompleteInput from "./AutocompleteInput.vue";

describe("对齐 React InputSpec 的输入控件", () => {
  it("ArrayInput：定长数组只有全部填写才提交完整数组，否则提交 undefined", async () => {
    const wrapper = mount(ArrayInput, {
      props: { modelValue: undefined, length: 2, type: "number", defaultValue: [0, 0] },
    });
    const inputs = wrapper.findAll("[data-wd-key^='array-input:']");
    expect(inputs).toHaveLength(2);
    expect(inputs[0].attributes("placeholder")).toBe("0");
    expect(inputs[1].attributes("placeholder")).toBe("0");

    await inputs[0].setValue("5");
    expect(wrapper.emitted("update:modelValue")![0]).toEqual([undefined]);
    await inputs[1].setValue("6");
    expect(wrapper.emitted("update:modelValue")![1]).toEqual([[5, 6]]);
  });

  it("DynamicArrayInput：按类型追加/删除，删空发送 undefined，maxLength 限制添加", async () => {
    const wrapper = mount(DynamicArrayInput, {
      props: { modelValue: [1, 2], type: "number" },
    });
    await wrapper.find("[data-wd-key='dynamic-array-add']").trigger("click");
    expect(wrapper.emitted("update:modelValue")![0]).toEqual([[1, 2, 0]]);

    await wrapper.find("[data-wd-key='dynamic-array-remove:0']").trigger("click");
    expect(wrapper.emitted("update:modelValue")![1]).toEqual([[2]]);

    await wrapper.setProps({ modelValue: [1] });
    await wrapper.find("[data-wd-key='dynamic-array-remove:0']").trigger("click");
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual([undefined]);

    const limited = mount(DynamicArrayInput, {
      props: { modelValue: [1, 2, 3, 4], type: "number", maxLength: 4 },
    });
    expect(limited.find("[data-wd-key='dynamic-array-add']").exists()).toBe(false);

    const color = mount(DynamicArrayInput, { props: { type: "color" } });
    await color.find("[data-wd-key='dynamic-array-add']").trigger("click");
    expect(color.emitted("update:modelValue")![0]).toEqual([["#000000"]]);
  });

  it("VariableAnchorOffsetCollectionInput：成对增删锚点与偏移", async () => {
    const wrapper = mount(VariableAnchorOffsetCollectionInput, {
      props: { modelValue: ["top", [1, 2]] },
    });
    expect(wrapper.find("[data-wd-key='anchor-offset-row:0']").exists()).toBe(true);
    const offsets = wrapper.findAll(".mut-anchor-offset__row input[type='number']");
    expect(offsets.map(input => (input.element as HTMLInputElement).value)).toEqual(["1", "2"]);

    await offsets[0].setValue("5");
    expect(wrapper.emitted("update:modelValue")![0]).toEqual([["top", [5, 2]]]);

    await wrapper.find("[data-wd-key='anchor-offset-add']").trigger("click");
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual([["top", [1, 2], "center", [0, 0]]]);

    await wrapper.find("[data-wd-key='anchor-offset-remove:0']").trigger("click");
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual([undefined]);
  });

  it("AutocompleteInput：可自由输入并渲染 datalist 候选", async () => {
    const wrapper = mount(AutocompleteInput, {
      props: { modelValue: "roads", options: ["roads", "rail"], dataWdKey: "demo-ac", ariaLabel: "Source Layer" },
    });
    const input = wrapper.find("[data-wd-key='demo-ac']");
    expect(input.element.tagName).toBe("INPUT");
    const listId = input.attributes("list")!;
    expect(wrapper.findAll(`#${listId} option`).map(o => o.attributes("value"))).toEqual(["roads", "rail"]);

    await input.setValue("");
    expect(wrapper.emitted("update:modelValue")![0]).toEqual([undefined]);
    await input.setValue("custom");
    expect(wrapper.emitted("update:modelValue")![1]).toEqual(["custom"]);
  });
});
