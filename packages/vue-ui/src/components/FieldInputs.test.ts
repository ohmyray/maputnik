import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import { nextTick } from "vue";
import FontListInput from "./FontListInput.vue";
import SpritePicker from "./SpritePicker.vue";
import SpecValueInput from "./SpecValueInput.vue";
import LayerEditor from "./LayerEditor.vue";
import { createTestContext, mountWithCordis } from "../test-utils";
import { ensureStyleValidity } from "@maputnik/core";

describe("FontListInput", () => {
  it("渲染已有字体栈并在尾部保留空输入框；输入与删除都会发送数组", async () => {
    const wrapper = mount(FontListInput, {
      props: { modelValue: ["Open Sans Regular"], fonts: ["Open Sans Regular", "Noto Sans"] },
    });
    const inputs = wrapper.findAll("input");
    expect(inputs).toHaveLength(2);
    expect(inputs.map(input => input.attributes("aria-label"))).toEqual(["字体 1", "字体 2"]);
    expect(wrapper.find("button").attributes("aria-label")).toBe("移除字体 1");
    expect(wrapper.find("button").attributes("title")).toBe("移除字体 1");
    expect(wrapper.find("datalist").exists()).toBe(false);
    await inputs[1].trigger("focus");
    expect(wrapper.findAll(".maputnik-autocomplete-menu-item").map(item => item.text())).toEqual(["Open Sans Regular", "Noto Sans"]);

    await inputs[1].setValue("Noto Sans");
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual([["Open Sans Regular", "Noto Sans"]]);

    await wrapper.find("button").trigger("click");
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual([["Noto Sans"]]);
  });

  it("空字体栈只显示一个空输入框", () => {
    const wrapper = mount(FontListInput, { props: { modelValue: [] } });
    expect(wrapper.findAll("input")).toHaveLength(1);
    expect(wrapper.find("button").exists()).toBe(false);
  });

  it("未设置字体时按 defaultValue 展示规范默认字体栈，并可编辑/删除", async () => {
    const wrapper = mount(FontListInput, {
      props: {
        modelValue: undefined,
        defaultValue: ["Open Sans Regular", "Arial Unicode MS Regular"],
        fonts: ["Open Sans Regular", "Arial Unicode MS Regular", "Noto Sans"],
      },
    });
    const inputs = wrapper.findAll("input");
    expect(inputs).toHaveLength(3);
    expect(inputs.map(input => (input.element as HTMLInputElement).value))
      .toEqual(["Open Sans Regular", "Arial Unicode MS Regular", ""]);
    expect(wrapper.findAll("button").map(button => button.attributes("aria-label")))
      .toEqual(["移除字体 1", "移除字体 2"]);

    await inputs[2].setValue("Noto Sans");
    expect(wrapper.emitted("update:modelValue")!.at(-1))
      .toEqual([["Open Sans Regular", "Arial Unicode MS Regular", "Noto Sans"]]);
    await wrapper.findAll("button")[0]!.trigger("click");
    expect(wrapper.emitted("update:modelValue")!.at(-1))
      .toEqual([["Arial Unicode MS Regular", "Noto Sans"]]);
  });
  it("畸形字体数组中的非字符串项显示为空行，编辑后写回纯字符串数组", async () => {
    const wrapper = mount(FontListInput, {
      props: { modelValue: ["Arial", 42, true, { x: 1 }] as any, fonts: ["Arial", "Noto Sans"] },
    });
    const inputs = wrapper.findAll("input");
    expect(inputs.map(input => (input.element as HTMLInputElement).value)).toEqual(["Arial", "", "", ""]);
    expect(wrapper.findAll("input").map(input => (input.element as HTMLInputElement).value).join(" ")).not.toContain("[object Object]");

    await inputs[1].setValue("Noto Sans");
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual([["Arial", "Noto Sans"]]);
  });
});

describe("SpritePicker", () => {
  it("无精灵目录时退化为 datalist 输入，修改发送字符串/undefined", async () => {
    const wrapper = mount(SpritePicker, {
      props: { modelValue: "airport", suggestions: ["airport", "park"] },
    });
    const input = wrapper.find("input");
    expect(input.attributes("list")).toBeTruthy();
    await input.setValue("park");
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual(["park"]);
    await input.setValue("");
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual([undefined]);
  });

  it("有精灵目录时展示筛选候选并支持点选", async () => {
    const wrapper = mount(SpritePicker, {
      props: {
        modelValue: "",
        sprites: [
          { id: "airport", imageUrl: "https://x/sprite.png", x: 0, y: 0, width: 10, height: 10, pixelRatio: 1 },
          { id: "park", imageUrl: "https://x/sprite.png", x: 10, y: 0, width: 10, height: 10, pixelRatio: 1, sdf: true },
        ],
      },
    });
    const input = wrapper.find("input");
    await input.trigger("focus");
    expect(wrapper.findAll("[data-wd-key^='sprite-option:']").map(n => n.text())).toEqual(["airport", "park"]);
    await input.setValue("pa");
    expect(wrapper.findAll("[data-wd-key^='sprite-option:']").map(n => n.text())).toEqual(["park"]);
    await wrapper.find("[data-wd-key='sprite-option:park']").trigger("click");
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual(["park"]);
  });
});

describe("SpecValueInput 字体与图标属性分派", () => {
  it("text-font 字段使用 FontListInput 并读取 SpecService 字体候选", async () => {
    const ctx = createTestContext();
    ctx.spec.setFonts(["Open Sans Regular", "Noto Sans"]);
    const wrapper = mountWithCordis(SpecValueInput, ctx, {
      props: {
        modelValue: ["Open Sans Regular"],
        fieldSpec: { type: "array", value: "string", values: ctx.spec.fonts },
        fieldName: "text-font",
      },
    });
    expect(wrapper.find(".mut-font-list").exists()).toBe(true);
    await wrapper.findAll("input")[1].trigger("focus");
    expect(wrapper.findAll(".maputnik-autocomplete-menu-item")).toHaveLength(2);
    await wrapper.findAll("input")[1].setValue("Noto Sans");
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual([["Open Sans Regular", "Noto Sans"]]);
  });

  it("text-font 未设置时传入规范默认字体栈，而不是只显示空行", () => {
    const ctx = createTestContext();
    const wrapper = mountWithCordis(SpecValueInput, ctx, {
      props: {
        modelValue: undefined,
        fieldSpec: {
          type: "array",
          value: "string",
          values: ctx.spec.fonts,
          default: ["Open Sans Regular", "Arial Unicode MS Regular"],
        },
        fieldName: "text-font",
      },
    });
    const inputs = wrapper.findAll("input");
    expect(inputs).toHaveLength(3);
    expect((inputs[0].element as HTMLInputElement).value).toBe("Open Sans Regular");
    expect((inputs[1].element as HTMLInputElement).value).toBe("Arial Unicode MS Regular");
  });

  it("text-font：非数组与混合原始值不伪装成字体名，编辑后写回字符串数组", async () => {
    const ctx = createTestContext();
    const mixed = mountWithCordis(SpecValueInput, ctx, {
      props: {
        modelValue: ["Arial", 42, true] as any,
        fieldSpec: { type: "array", value: "string", values: ctx.spec.fonts },
        fieldName: "text-font",
      },
    });
    const mixedInputs = mixed.findAll("input");
    expect(mixedInputs.map(input => (input.element as HTMLInputElement).value)).toEqual(["Arial", "", ""]);
    await mixedInputs[1].setValue("Noto Sans");
    expect(mixed.emitted("update:modelValue")!.at(-1)).toEqual([["Arial", "Noto Sans"]]);

    const scalar = mountWithCordis(SpecValueInput, ctx, {
      props: {
        modelValue: 42 as any,
        fieldSpec: {
          type: "array",
          value: "string",
          values: ctx.spec.fonts,
          default: ["Open Sans Regular", "Arial Unicode MS Regular"],
        },
        fieldName: "text-font",
      },
    });
    const scalarInputs = scalar.findAll("input");
    expect(scalarInputs).toHaveLength(1);
    expect((scalarInputs[0].element as HTMLInputElement).value).toBe("");
    expect((scalarInputs[0].element as HTMLInputElement).value).not.toBe("Open Sans Regular");
    await scalarInputs[0].setValue("Noto Sans");
    expect(scalar.emitted("update:modelValue")!.at(-1)).toEqual([["Noto Sans"]]);
  });

  it("icon-image 字段使用 SpritePicker 并显示 ctx.spec.spriteCatalog 的候选", async () => {
    const ctx = createTestContext();
    ctx.spec.setSpriteCatalog([
      { id: "airport", x: 0, y: 0, width: 10, height: 10, pixelRatio: 1, imageUrl: "https://x/a.png" },
      { id: "park", x: 10, y: 0, width: 10, height: 10, pixelRatio: 1, imageUrl: "https://x/a.png" },
    ]);
    const wrapper = mountWithCordis(SpecValueInput, ctx, {
      props: {
        modelValue: "airport",
        fieldSpec: { type: "string", values: ctx.spec.sprites, default: "airport" },
        fieldName: "icon-image",
      },
    });
    expect(wrapper.find(".mut-sprite-picker").exists()).toBe(true);
    const input = wrapper.find("input");
    await input.setValue("");
    await input.trigger("focus");
    expect(wrapper.findAll("[data-wd-key^='sprite-option:']")).toHaveLength(2);
    await wrapper.find("[data-wd-key='sprite-option:park']").trigger("click");
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual(["park"]);
  });
});

describe("LayerEditor 过滤器字段补全", () => {
  it("把 sourceCatalog 中当前 source-layer 的字段传给过滤器属性候选", async () => {
    const style = ensureStyleValidity({
      version: 8,
      id: "filter-fields",
      sources: { roads: { type: "vector", url: "https://x/tiles.json" } },
      layers: [{
        id: "roads",
        type: "line",
        source: "roads",
        "source-layer": "road",
        filter: ["all", ["==", "class", "main"]],
      }],
    } as any);
    const ctx = createTestContext(style);
    ctx.style.setSourceCatalog({
      roads: { ...(ctx.style.sourceCatalog.roads as any), layers: ["road"], fields: { road: ["class", "name", "oneway"] } },
    });
    const wrapper = mountWithCordis(LayerEditor, ctx);
    const input = wrapper.find(".mut-single-filter__prop");
    expect(input.exists()).toBe(true);
    await input.setValue("");
    await nextTick();
    await nextTick();
    expect(wrapper.findAll(".maputnik-autocomplete-menu-item").map(item => item.text())).toEqual(["class", "name", "oneway"]);
  });
});