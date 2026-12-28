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
    expect(inputs[0].attributes("list")).toBeTruthy();
    expect(wrapper.findAll("datalist option").map(option => option.attributes("value"))).toEqual(["kind", "name"]);

    const options = wrapper.find("select").findAll("option").map(option => option.element.value);
    expect(options).toEqual(otherFilterOps);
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

  it("没有可用属性时不会渲染 datalist", () => {
    const wrapper = mount(SingleFilterEditor, { props: { filter: ["==", "kind", "city"] } });
    expect(wrapper.find("datalist").exists()).toBe(false);
    expect(wrapper.find("input").attributes("list")).toBeUndefined();
  });
});