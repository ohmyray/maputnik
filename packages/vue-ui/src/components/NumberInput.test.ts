import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import NumberInput from "./NumberInput.vue";

describe("NumberInput", () => {
  it("保留草稿并实时提交合法数值，清空和失焦按受控值恢复", async () => {
    const wrapper = mount(NumberInput, {
      props: { modelValue: 5, min: 0, max: 10, defaultValue: 3, ariaLabel: "Depth" },
    });
    const input = wrapper.find("input");
    expect(input.classes()).toContain("mut-number-input");
    expect(input.attributes("type")).toBe("text");
    expect(input.attributes("placeholder")).toBe("3");
    expect((input.element as HTMLInputElement).value).toBe("5");

    await input.trigger("focus");
    await input.setValue("7");
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual([7]);
    await wrapper.setProps({ modelValue: 7 });
    await input.setValue("7.");
    expect(wrapper.emitted("update:modelValue")!.length).toBe(1);
    await input.setValue("11");
    expect(wrapper.emitted("update:modelValue")!.length).toBe(1);
    expect((input.element as HTMLInputElement).value).toBe("11");
    await input.trigger("blur");
    expect((input.element as HTMLInputElement).value).toBe("7");

    await input.setValue("");
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual([undefined]);
  });

  it("allowRange 同时渲染范围与文本输入，并保留 data-wd-key 后缀", () => {
    const wrapper = mount(NumberInput, {
      props: {
        modelValue: 12,
        min: 0,
        max: 24,
        allowRange: true,
        rangeStep: 1,
        ariaLabel: "Min Zoom",
        dataWdKey: "min-zoom.input",
      },
    });
    const container = wrapper.find(".mut-number-container");
    expect(container.exists()).toBe(true);
    expect(container.attributes("data-wd-key")).toBe("min-zoom.input");
    const range = wrapper.find("[data-wd-key='min-zoom.input-range']");
    const text = wrapper.find("[data-wd-key='min-zoom.input-text']");
    expect(range.attributes()).toMatchObject({ type: "range", min: "0", max: "24", step: "any" });
    expect(range.attributes("aria-label")).toBe("Min Zoom range");
    expect((range.element as HTMLInputElement).value).toBe("12");
    expect(text.classes()).toContain("mut-number-input");
    expect((text.element as HTMLInputElement).value).toBe("12");
    expect(text.attributes("aria-label")).toBe("Min Zoom");

    return Promise.resolve();
  });

  it("范围拖动按 rangeStep 吸附并限制在 min/max 内，键盘步进固定 ±rangeStep", async () => {
    const wrapper = mount(NumberInput, {
      props: { modelValue: 5, min: 0, max: 10, allowRange: true, rangeStep: 1 },
    });
    const range = wrapper.find("input[type='range']");
    await range.trigger("pointerdown");
    await range.setValue("2.4");
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual([2]);
    await range.setValue("2.6");
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual([3]);

    await wrapper.setProps({ modelValue: 3 });
    await range.trigger("keydown", { key: "ArrowRight" });
    await range.setValue("4");
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual([4]);
    await range.trigger("keydown", { key: "ArrowLeft" });
    await range.setValue("3");
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual([2]);

    await range.trigger("pointerdown");
    await range.setValue("12");
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual([10]);
    await range.setValue("-2");
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual([0]);
    await range.setValue("-0");
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual([0]);
  });

  it("范围模式空值与越界文本失焦后回到当前有效值，空值显示 defaultValue", async () => {
    const wrapper = mount(NumberInput, {
      props: { modelValue: 6, min: 0, max: 24, allowRange: true, defaultValue: 3 },
    });
    const text = wrapper.find("input[type='text']");
    await text.trigger("focus");
    await text.setValue("30");
    expect(wrapper.emitted("update:modelValue")).toBeUndefined();
    await text.trigger("blur");
    expect((text.element as HTMLInputElement).value).toBe("6");
    await wrapper.setProps({ modelValue: undefined });
    expect((text.element as HTMLInputElement).value).toBe("");
    expect(text.attributes("placeholder")).toBe("3");
  });
});
