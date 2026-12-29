import { describe, expect, it } from "vitest";
import PropertyGroup from "./PropertyGroup.vue";
import { createTestContext, mountWithCordis } from "../test-utils";
import type { StyleLayer } from "@maputnik/core";

const fillLayer = {
  id: "buildings",
  type: "fill",
  source: "places",
  paint: { "fill-color": "#3366ff", "fill-opacity": 0.8 },
  layout: { visibility: "visible" },
} as unknown as StyleLayer;

describe("PropertyGroup", () => {
  it("为分组内每个字段渲染 FieldFunction，字段定义来自 SpecService", () => {
    const ctx = createTestContext();
    const wrapper = mountWithCordis(PropertyGroup, ctx, {
      props: { layer: fillLayer, groupFields: ["fill-color", "fill-opacity"], errors: {} },
    });
    const fields = wrapper.findAll(".mut-field");
    expect(fields).toHaveLength(2);
    expect(fields[0].find(".mut-field__label").text()).toContain("颜色");
    expect(fields[1].find(".mut-field__label").text()).toContain("不透明度");
    expect((fields[0].find("input[type='text']").element as HTMLInputElement).value).toBe("#3366ff");
    expect((fields[1].find("[data-wd-key='spec-field-input:fill-opacity']").element as HTMLInputElement).value).toBe("0.8");
  });

  it("修改 paint 属性时派发 change(group, property, value)", async () => {
    const ctx = createTestContext();
    const wrapper = mountWithCordis(PropertyGroup, ctx, {
      props: { layer: fillLayer, groupFields: ["fill-color", "fill-opacity"], errors: {} },
    });
    await wrapper.find("[data-wd-key='spec-field-input:fill-opacity']").setValue("0.5");
    expect(wrapper.emitted("change")![0]).toEqual(["paint", "fill-opacity", 0.5]);

    await wrapper.find("[data-wd-key='spec-field-container:fill-color'] input[type='text']").setValue("#ff0000");
    expect(wrapper.emitted("change")![1]).toEqual(["paint", "fill-color", "#ff0000"]);
  });

  it("图层尚无 paint 块时修改绘制属性仍归入 paint 分组", async () => {
    const ctx = createTestContext();
    const emptyLayer = {
      id: "empty-fill",
      type: "fill",
      source: "places",
      "source-layer": "earth",
    } as unknown as StyleLayer;
    const wrapper = mountWithCordis(PropertyGroup, ctx, {
      props: { layer: emptyLayer, groupFields: ["fill-color"], errors: {} },
    });
    await wrapper.find("[data-wd-key='spec-field-container:fill-color'] input[type='text']").setValue("#ddccaa");
    expect(wrapper.emitted("change")![0]).toEqual(["paint", "fill-color", "#ddccaa"]);
  });

  it("修改 layout 属性时组名称为 layout", async () => {
    const ctx = createTestContext();
    const wrapper = mountWithCordis(PropertyGroup, ctx, {
      props: { layer: fillLayer, groupFields: ["visibility"], errors: {} },
    });
    const radio = wrapper.find("input[type='radio'][value='none']");
    expect(radio.exists()).toBe(true);
    await radio.setValue();
    expect(wrapper.emitted("change")![0]).toEqual(["layout", "visibility", "none"]);
  });

  it("把 errors 透传给对应字段", () => {
    const ctx = createTestContext();
    const wrapper = mountWithCordis(PropertyGroup, ctx, {
      props: {
        layer: fillLayer,
        groupFields: ["fill-color"],
        errors: { "paint.fill-color": { message: "bad color" } },
      },
    });
    expect(wrapper.find(".mut-field__error").text()).toBe("bad color");
  });
});