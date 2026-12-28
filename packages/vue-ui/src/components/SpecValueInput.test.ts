import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import SpecValueInput from "./SpecValueInput.vue";

describe("SpecValueInput", () => {
  it("number：修改发送数字，清空发送 undefined，并设置 min/max/placeholder", async () => {
    const wrapper = mount(SpecValueInput, {
      props: { modelValue: 2, fieldSpec: { type: "number", minimum: 0, maximum: 10, default: 1 }, fieldName: "fill-opacity" },
    });
    const input = wrapper.find("input[type='number']");
    expect(input.attributes("min")).toBe("0");
    expect(input.attributes("max")).toBe("10");
    expect(input.attributes("placeholder")).toBe("1");
    expect(input.attributes("aria-label")).toBe("fill-opacity");
    expect((input.element as HTMLInputElement).value).toBe("2");

    await input.setValue("4.5");
    expect(wrapper.emitted("update:modelValue")![0]).toEqual([4.5]);

    await input.setValue("");
    expect(wrapper.emitted("update:modelValue")![1]).toEqual([undefined]);
  });

  it("boolean：勾选切换为布尔值", async () => {
    const wrapper = mount(SpecValueInput, {
      props: { modelValue: false, fieldSpec: { type: "boolean" }, fieldName: "fill-antialias" },
    });
    const checkbox = wrapper.find("input[type='checkbox']");
    expect((checkbox.element as HTMLInputElement).checked).toBe(false);
    expect(wrapper.text()).toContain("false");

    await checkbox.setValue(true);
    expect(wrapper.emitted("update:modelValue")![0]).toEqual([true]);
  });

  it("enum：渲染空选项 + 规范枚举值（首字母大写展示），选择空值发送 undefined", async () => {
    const wrapper = mount(SpecValueInput, {
      props: {
        modelValue: "visible",
        fieldSpec: { type: "enum", values: { visible: { doc: "" }, none: { doc: "" } } },
      },
    });
    const select = wrapper.find("select");
    expect(select.findAll("option").map(option => option.text())).toEqual(["无值", "Visible", "None"]);

    await select.setValue("none");
    expect(wrapper.emitted("update:modelValue")![0]).toEqual(["none"]);

    await select.setValue("");
    expect(wrapper.emitted("update:modelValue")![1]).toEqual([undefined]);
  });

  it("color：颜色色块与文本输入联动，短 hex 会展开", async () => {
    const wrapper = mount(SpecValueInput, {
      props: { modelValue: "#f00", fieldSpec: { type: "color", default: "#000000" } },
    });
    const color = wrapper.find("input[type='color']");
    const text = wrapper.find("input[type='text']");
    expect((color.element as HTMLInputElement).value).toBe("#ff0000");
    expect((text.element as HTMLInputElement).value).toBe("#f00");

    await color.setValue("#00ff00");
    expect(wrapper.emitted("update:modelValue")![0]).toEqual(["#00ff00"]);

    await text.setValue("rgba(1, 2, 3, 0.5)");
    expect(wrapper.emitted("update:modelValue")![1]).toEqual(["rgba(1, 2, 3, 0.5)"]);

    await text.setValue("");
    expect(wrapper.emitted("update:modelValue")![2]).toEqual([undefined]);
  });

  it("string：带建议值时渲染 datalist，修改发送字符串", async () => {
    const wrapper = mount(SpecValueInput, {
      props: {
        modelValue: "Open Sans Regular",
        fieldSpec: { type: "string", values: ["Open Sans Regular", "Arial Unicode MS Regular"], default: "Open Sans Regular" },
        fieldName: "text-field",
      },
    });
    const input = wrapper.find("input[type='text']");
    const listId = input.attributes("list");
    expect(listId).toBeTruthy();
    expect(wrapper.findAll(`#${listId} option`)).toHaveLength(2);

    await input.setValue("Arial Unicode MS Regular");
    expect(wrapper.emitted("update:modelValue")![0]).toEqual(["Arial Unicode MS Regular"]);
  });

  it("未知/复杂类型退化为 JSON 字面量输入框，仅提交合法 JSON", async () => {
    const wrapper = mount(SpecValueInput, {
      props: { modelValue: [1, 2], fieldSpec: { type: "array", default: [0] } },
    });
    const input = wrapper.find(".mut-json-literal input");
    expect(input.exists()).toBe(true);

    await input.setValue("[3, 4]");
    await input.trigger("change");
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual([[3, 4]]);
  });
});