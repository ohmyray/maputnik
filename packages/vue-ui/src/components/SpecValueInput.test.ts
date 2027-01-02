import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import SpecValueInput from "./SpecValueInput.vue";

describe("SpecValueInput", () => {
  it("number：文本输入保留小数草稿，合法值实时提交，越界值不提交并在失焦恢复", async () => {
    const wrapper = mount(SpecValueInput, {
      props: { modelValue: 2, fieldSpec: { type: "number", minimum: 0, maximum: 10, default: 1 }, fieldName: "fill-opacity" },
    });
    const input = wrapper.find("[data-wd-key='spec-field-input:fill-opacity']");
    expect(wrapper.find("[data-wd-key='spec-field:fill-opacity']").exists()).toBe(true);
    expect(input.attributes("type")).toBe("text");
    expect(input.attributes("aria-valuemin")).toBe("0");
    expect(input.attributes("aria-valuemax")).toBe("10");
    expect(input.attributes("placeholder")).toBe("1");
    expect(input.attributes("aria-label")).toBe("不透明度");
    expect((input.element as HTMLInputElement).value).toBe("2");

    await input.setValue("0.");
    expect((input.element as HTMLInputElement).value).toBe("0.");
    expect(wrapper.emitted("update:modelValue")![0]).toEqual([0]);
    await input.trigger("blur");
    expect((input.element as HTMLInputElement).value).toBe("0");

    await input.setValue("12");
    expect(wrapper.emitted("update:modelValue")).toHaveLength(1);
    await input.trigger("blur");
    expect((input.element as HTMLInputElement).value).toBe("2");

    await input.setValue("4.5");
    expect(wrapper.emitted("update:modelValue")![1]).toEqual([4.5]);

    await input.setValue("");
    expect(wrapper.emitted("update:modelValue")![2]).toEqual([undefined]);
  });

  it("未传 ariaLabel 时使用本地化字段标签，显式 ariaLabel 优先，无字段名回退为通用值名称", () => {
    const localized = mount(SpecValueInput, {
      props: { modelValue: 1, fieldSpec: { type: "number" }, fieldName: "fill-opacity" },
    });
    expect(localized.find("input").attributes("aria-label")).toBe("不透明度");

    const explicit = mount(SpecValueInput, {
      props: { modelValue: 1, fieldSpec: { type: "number" }, fieldName: "fill-opacity", ariaLabel: "自定义名称" },
    });
    expect(explicit.find("input").attributes("aria-label")).toBe("自定义名称");

    const fallback = mount(SpecValueInput, {
      props: { modelValue: "x", fieldSpec: { type: "string" } },
    });
    expect(fallback.find("input").attributes("aria-label")).toBe("值");
  });

  it("boolean：勾选切换为布尔值，未设置时使用字段默认值", async () => {
    const wrapper = mount(SpecValueInput, {
      props: { modelValue: false, fieldSpec: { type: "boolean" }, fieldName: "fill-antialias" },
    });
    const checkbox = wrapper.find("input[type='checkbox']");
    expect(wrapper.find("[data-wd-key='spec-field:fill-antialias']").exists()).toBe(true);
    expect(checkbox.attributes("data-wd-key")).toBe("spec-field-input:fill-antialias");
    expect((checkbox.element as HTMLInputElement).checked).toBe(false);
    expect(wrapper.text()).toContain("否");

    await checkbox.setValue(true);
    expect(wrapper.emitted("update:modelValue")![0]).toEqual([true]);

    const defaulted = mount(SpecValueInput, {
      props: { modelValue: undefined, fieldSpec: { type: "boolean", default: true }, fieldName: "fill-antialias" },
    });
    const defaultedCheckbox = defaulted.find("input[type='checkbox']");
    expect((defaultedCheckbox.element as HTMLInputElement).checked).toBe(true);
    expect(defaulted.text()).toContain("是");
    await defaultedCheckbox.setValue(false);
    expect(defaulted.emitted("update:modelValue")![0]).toEqual([false]);
  });

  it("boolean：畸形真值不显示为已勾选，避免把非法值误呈现为「是」", () => {
    for (const bad of ["bad", 1, {}, ["yes"]] as const) {
      const wrapper = mount(SpecValueInput, {
        props: { modelValue: bad as any, fieldSpec: { type: "boolean" }, fieldName: "fill-antialias" },
      });
      const checkbox = wrapper.find("input[type='checkbox']");
      expect((checkbox.element as HTMLInputElement).checked).toBe(false);
      expect(wrapper.text()).toContain("否");
      expect(wrapper.text()).not.toContain("是");
    }
  });

  it("enum：短枚举渲染原生单选框（不包含空选项），选择发送对应值", async () => {
    const wrapper = mount(SpecValueInput, {
      props: {
        modelValue: "visible",
        fieldName: "visibility",
        fieldSpec: { type: "enum", values: { visible: { doc: "" }, none: { doc: "" } } },
      },
    });
    expect(wrapper.find("select").exists()).toBe(false);
    expect(wrapper.find("fieldset.mut-enum-radio").exists()).toBe(true);
    const radios = wrapper.findAll(".mut-enum-radio input[type='radio']");
    expect(radios.map(radio => (radio.element as HTMLInputElement).value)).toEqual(["visible", "none"]);
    expect(wrapper.text()).toContain("显示");
    expect(wrapper.text()).toContain("隐藏");
    expect(wrapper.text()).not.toContain("Visible");
    expect(wrapper.text()).not.toContain("None");
    expect(wrapper.text()).not.toContain("无值");

    await radios[1].setValue();
    expect(wrapper.emitted("update:modelValue")![0]).toEqual(["none"]);
  });

  it("enum：常见样式枚举值与图层类型标签按中文词典展示，未收录值仍回退首字母大写", async () => {
    const placement = mount(SpecValueInput, {
      props: {
        modelValue: "point",
        fieldName: "symbol-placement",
        fieldSpec: {
          type: "enum",
          values: { point: { doc: "" }, line: { doc: "" }, "line-center": { doc: "" } },
        },
      },
    });
    expect(placement.findAll(".mut-enum-radio label").map(label => label.text())).toEqual(["点", "线", "线中心"]);

    const anchor = mount(SpecValueInput, {
      props: {
        modelValue: "center",
        fieldName: "icon-anchor",
        fieldSpec: {
          type: "enum",
          values: { center: {}, left: {}, right: {}, top: {} },
        },
      },
    });
    const anchorOptions = anchor.find("select").findAll("option");
    expect(anchorOptions.map(option => option.text())).toEqual(["中心", "左", "右", "顶部"]);

    const unknown = mount(SpecValueInput, {
      props: {
        modelValue: "a",
        fieldName: "custom-enum",
        fieldSpec: { type: "enum", values: { a: {}, b: {}, c: {}, d: {} } },
      },
    });
    expect(unknown.find("select").findAll("option").map(option => option.text())).toEqual(["A", "B", "C", "D"]);
  });

  it("enum：超过 3 个选项时渲染原生下拉框且无空选项", async () => {
    const wrapper = mount(SpecValueInput, {
      props: {
        modelValue: "a",
        fieldSpec: {
          type: "enum",
          values: { a: { doc: "" }, b: { doc: "" }, c: { doc: "" }, d: { doc: "" } },
        },
      },
    });
    const select = wrapper.find("select");
    expect(select.exists()).toBe(true);
    expect(select.findAll("option").map(option => option.text())).toEqual(["A", "B", "C", "D"]);
    await select.setValue("d");
    expect(wrapper.emitted("update:modelValue")![0]).toEqual(["d"]);
  });

  it("color：颜色色块与文本输入联动并透传测试钩子", async () => {
    const wrapper = mount(SpecValueInput, {
      props: { modelValue: "#f00", fieldSpec: { type: "color", default: "#000000" }, fieldName: "fill-color" },
    });
    expect(wrapper.find("[data-wd-key='spec-field:fill-color']").exists()).toBe(true);
    const text = wrapper.find("[data-wd-key='spec-field-input:fill-color']");
    expect(text.classes()).toContain("maputnik-color");
    expect(wrapper.find(".maputnik-color-swatch").exists()).toBe(true);
    expect((text.element as HTMLInputElement).value).toBe("#f00");

    await wrapper.find(".maputnik-color-swatch").trigger("click");
    expect(wrapper.find(".chrome-picker").exists()).toBe(true);

    await text.setValue("rgba(1, 2, 3, 0.5)");
    expect(wrapper.emitted("update:modelValue")![0]).toEqual(["rgba(1, 2, 3, 0.5)"]);

    await text.setValue("");
    expect(wrapper.emitted("update:modelValue")![1]).toEqual([undefined]);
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

  it("string / formatted：数字、布尔、对象等畸形值不显示为文本，编辑后写回字符串", async () => {
    for (const bad of [42, true, { x: 1 }, ["a"]] as const) {
      const wrapper = mount(SpecValueInput, {
        props: { modelValue: bad as any, fieldSpec: { type: "formatted", default: "名称" }, fieldName: "text-field" },
      });
      const input = wrapper.find("input[type='text']");
      expect((input.element as HTMLInputElement).value).toBe("");
      expect(input.attributes("placeholder")).toBe("名称");
    }
    const editable = mount(SpecValueInput, {
      props: { modelValue: 42, fieldSpec: { type: "string" }, fieldName: "name" },
    });
    const input = editable.find("input[type='text']");
    expect((input.element as HTMLInputElement).value).toBe("");
    expect(input.attributes("placeholder")).toBe("无值");
    await input.setValue("新名称");
    expect(editable.emitted("update:modelValue")![0]).toEqual(["新名称"]);
  });

  it("未知/复杂类型退化为 JSON 字面量输入框，仅提交合法 JSON", async () => {
    const wrapper = mount(SpecValueInput, {
      props: { modelValue: { a: 1 }, fieldSpec: { type: "unknown-complex" } },
    });
    const input = wrapper.find(".mut-json-literal input");
    expect(input.exists()).toBe(true);

    await input.setValue("[3, 4]");
    await input.trigger("change");
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual([[3, 4]]);
  });
  it("enum 与 complex 等子输入也透传 spec-field-input 钩子", () => {
    const enumWrapper = mount(SpecValueInput, {
      props: {
        modelValue: "a",
        fieldSpec: { type: "enum", values: { a: { doc: "" }, b: { doc: "" }, c: { doc: "" }, d: { doc: "" } } },
        fieldName: "text-transform",
      },
    });
    expect(enumWrapper.find("select").attributes("data-wd-key")).toBe("spec-field-input:text-transform");
    expect(enumWrapper.find("[data-wd-key='spec-field:text-transform']").exists()).toBe(true);
  });
});
