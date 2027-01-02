import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import SingleFilterEditor from "./SingleFilterEditor.vue";
import { otherFilterOps } from "@maputnik/core";

describe("SingleFilterEditor", () => {
  it("渲染属性、运算符与参数输入框，运算符包含全部非组合运算符", () => {
    const wrapper = mount(SingleFilterEditor, {
      props: { filter: ["==", "kind", "city"], properties: { kind: {}, name: {} } },
    });
    const inputs = wrapper.findAll("input");
    expect(inputs).toHaveLength(2);
    expect((inputs[0].element as HTMLInputElement).value).toBe("kind");
    expect((inputs[1].element as HTMLInputElement).value).toBe("city");
    expect(wrapper.find("datalist").exists()).toBe(false);

    const options = wrapper.find("select").findAll("option");
    expect(options.map(option => option.element.value)).toEqual(otherFilterOps);
    // 符号运算符保持原样，旧式英文关键字显示中文标签但仍提交原始运算符值
    const labels = Object.fromEntries(options.map(option => [option.element.value, option.text()]));
    expect(labels).toMatchObject({ in: "属于", "!in": "不属于", has: "存在", "!has": "不存在", "==": "==" });
  });

  it("带行号时生成唯一且本地化的属性/运算符/值名称与属性占位符", () => {
    const wrapper = mount(SingleFilterEditor, {
      props: { filter: ["==", "kind", "city"], properties: { kind: {} }, index: 0 },
    });
    const prop = wrapper.find(".mut-single-filter__prop");
    expect(prop.attributes("aria-label")).toBe("过滤器 1 属性");
    expect(prop.attributes("placeholder")).toBe("属性");
    expect(wrapper.find("select").attributes("aria-label")).toBe("过滤器 1 运算符");
    expect(wrapper.findAll("input")[1].attributes("aria-label")).toBe("过滤器 1 值");

    const standalone = mount(SingleFilterEditor, { props: { filter: ["==", "kind", "city"] } });
    expect(standalone.find(".mut-single-filter__prop").attributes("aria-label")).toBe("属性");
    expect(standalone.find("select").attributes("aria-label")).toBe("运算符");
    expect(standalone.findAll("input")[1].attributes("aria-label")).toBe("值");
  });

  it("修改属性名生成新的过滤器", async () => {
    const wrapper = mount(SingleFilterEditor, {
      props: { filter: ["==", "kind", "city"], properties: { kind: {}, name: {} } },
    });
    await wrapper.findAll("input")[0].setValue("name");
    expect(wrapper.emitted("update:modelValue")![0]).toEqual([["==", "name", "city"]]);
  });

  it("切换运算符：has 去掉参数，其他运算符在空参数时补空字符串", async () => {
    const selectWrapper = mount(SingleFilterEditor, {
      props: { filter: ["==", "kind", "city"] },
    });
    await selectWrapper.find("select").setValue("has");
    expect(selectWrapper.emitted("update:modelValue")![0]).toEqual([["has", "kind"]]);

    const secondWrapper = mount(SingleFilterEditor, {
      props: { filter: ["has", "kind"] },
    });
    expect(secondWrapper.findAll("input")).toHaveLength(1);
    await secondWrapper.find("select").setValue("!has");
    expect(secondWrapper.emitted("update:modelValue")![0]).toEqual([["!has", "kind"]]);

    const thirdWrapper = mount(SingleFilterEditor, {
      props: { filter: ["has", "kind"] },
    });
    await thirdWrapper.find("select").setValue("==");
    expect(thirdWrapper.emitted("update:modelValue")![0]).toEqual([["==", "kind", ""]]);
  });

  it("修改参数：逗号拆分并解析数字/布尔值", async () => {
    const wrapper = mount(SingleFilterEditor, {
      props: { filter: ["in", "kind", "city", "town"] },
    });
    const args = wrapper.findAll("input")[1];
    expect((args.element as HTMLInputElement).value).toBe("city,town");

    await args.setValue("city,town,5");
    expect(wrapper.emitted("update:modelValue")![0]).toEqual([["in", "kind", "city", "town", 5]]);

    const numeric = mount(SingleFilterEditor, {
      props: { filter: [">=", "rank", 1] },
    });
    await numeric.findAll("input")[1].setValue("3");
    expect(numeric.emitted("update:modelValue")![0]).toEqual([[">=", "rank", 3]]);
  });

  it("可用属性通过组合框菜单展示，空属性列表不显示候选项", async () => {
    const withProps = mount(SingleFilterEditor, {
      props: { filter: ["==", "kind", "city"], properties: { kind: {}, name: {} } },
    });
    const input = withProps.find(".mut-single-filter__prop");
    await input.setValue("");
    expect(withProps.findAll(".maputnik-autocomplete-menu-item").map(item => item.text())).toEqual(["kind", "name"]);
    expect(withProps.find("datalist").exists()).toBe(false);

    const withoutProps = mount(SingleFilterEditor, { props: { filter: ["==", "kind", "city"] } });
    await withoutProps.find("input").trigger("focus");
    expect(withoutProps.findAll(".maputnik-autocomplete-menu-item")).toHaveLength(0);
  });
});