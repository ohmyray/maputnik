import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import JsonLiteralInput from "./JsonLiteralInput.vue";

describe("JsonLiteralInput", () => {
  it("合法 JSON 在 change 时提交解析结果", async () => {
    const wrapper = mount(JsonLiteralInput, { props: { modelValue: [1, 2] } });
    const input = wrapper.find("input");
    expect((input.element as HTMLInputElement).value).toBe("[1, 2]");

    await input.setValue('{"a": true}');
    await input.trigger("change");
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual([{ a: true }]);
    expect(wrapper.find(".mut-json-literal__error").exists()).toBe(false);
  });

  it("非法 JSON 显示错误且不提交", async () => {
    const wrapper = mount(JsonLiteralInput, { props: { modelValue: [1] } });
    const input = wrapper.find("input");

    await input.setValue("[1, ");
    await input.trigger("change");
    expect(wrapper.emitted("update:modelValue")).toBeUndefined();
    expect(wrapper.find(".mut-json-literal__error").text()).toBe("JSON 值格式不正确");
    expect(wrapper.classes()).toContain("is-invalid");
  });

  it("按 Enter 提交，空字符串提交 undefined", async () => {
    const wrapper = mount(JsonLiteralInput, { props: { modelValue: "x" } });
    const input = wrapper.find("input");

    await input.setValue('"hello"');
    await input.trigger("keydown", { key: "Enter" });
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual(["hello"]);

    await input.setValue("   ");
    await input.trigger("change");
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual([undefined]);
  });

  it("Enter 提交后父组件回传值再触发 change 不重复提交", async () => {
    const wrapper = mount(JsonLiteralInput, { props: { modelValue: [1] } });
    const input = wrapper.find("input");
    const el = input.element as HTMLInputElement;

    // 模拟输入过程（只触发 input，不触发 change）
    el.value = "[1, 2]";
    await input.trigger("input");
    expect(wrapper.emitted("update:modelValue")).toBeUndefined();

    await input.trigger("keydown", { key: "Enter" });
    expect(wrapper.emitted("update:modelValue")).toHaveLength(1);
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual([[1, 2]]);

    await wrapper.setProps({ modelValue: [1, 2] });
    await input.trigger("change");
    expect(wrapper.emitted("update:modelValue")).toHaveLength(1);

    el.value = "[3]";
    await input.trigger("input");
    await input.trigger("change");
    expect(wrapper.emitted("update:modelValue")).toHaveLength(2);
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual([[3]]);
  });

  it("空值重复 change 只提交一次 undefined", async () => {
    const wrapper = mount(JsonLiteralInput, { props: { modelValue: undefined } });
    const input = wrapper.find("input");

    await input.setValue("   ");
    await input.trigger("change");
    await input.trigger("change");
    expect(wrapper.emitted("update:modelValue")).toBeUndefined();
  });

  it("聚焦期间忽略外部 modelValue 变化，失焦后同步", async () => {
    const wrapper = mount(JsonLiteralInput, { props: { modelValue: 1 } });
    const input = wrapper.find("input");

    await input.trigger("focus");
    await input.setValue("12");
    await wrapper.setProps({ modelValue: 99 });
    expect((input.element as HTMLInputElement).value).toBe("12");

    await input.trigger("blur");
    await wrapper.setProps({ modelValue: 100 });
    expect((input.element as HTMLInputElement).value).toBe("100");
  });
});