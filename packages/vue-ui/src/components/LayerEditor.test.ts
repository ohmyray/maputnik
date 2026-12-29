import { describe, expect, it } from "vitest";
import { defineComponent } from "vue";
import LayerEditor from "./LayerEditor.vue";
import { createTestContext, mountWithCordis } from "../test-utils";
import { createEmptyStyle, ensureStyleValidity } from "@maputnik/core";
import type { StyleSpecificationWithId } from "@maputnik/core";

const JsonCodeEditorStub = { name: "JsonCodeEditor", props: ["modelValue", "lintType", "fieldSpec"], template: "<div class='json-editor-stub' />" };

function mountEditor(ctx = createTestContext(), selectIndex = 1) {
  ctx.style.selectLayer(selectIndex);
  return mountWithCordis(LayerEditor, ctx, {
    stubs: { JsonCodeEditor: JsonCodeEditorStub },
  });
}

const groupedStyle = (): StyleSpecificationWithId => ensureStyleValidity({
  version: 8,
  id: "layer-editor-test",
  sources: {
    places: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
    roads: { type: "vector", url: "https://example.com/tiles.json" },
  },
  layers: [
    { id: "background", type: "background", paint: { "background-color": "#ffffff" } },
    {
      id: "buildings",
      type: "fill",
      source: "places",
      paint: { "fill-color": "#3366ff", "fill-opacity": 0.8 },
    },
    { id: "pois", type: "circle", source: "places", paint: { "circle-radius": 4 } },
  ],
} as any);

describe("LayerEditor", () => {
  it("没有选中图层时显示占位提示", () => {
    const ctx = createTestContext(createEmptyStyle());
    const wrapper = mountWithCordis(LayerEditor, ctx, { stubs: { JsonCodeEditor: JsonCodeEditorStub } });
    expect(wrapper.find(".mut-empty").text()).toContain("未选中图层");
  });

  it("展示标题、操作按钮与按图层类型生成的折叠分组", () => {
    const wrapper = mountEditor();
    expect(wrapper.find(".mut-layer-editor__title").text()).toBe("图层: 'buildings'");
    const titles = wrapper.findAll(".mut-group__title").map(node => node.text());
    expect(titles).toEqual(["图层", "过滤器", "绘制属性", "布局属性", "JSON编辑器"]);
    expect(wrapper.find(".json-editor-stub").exists()).toBe(true);
    // 默认展开全部分组
    expect(wrapper.findAll(".mut-group").every(group => group.classes().includes("is-open"))).toBe(true);
  });

  it("点击分组标题可以折叠与展开", async () => {
    const wrapper = mountEditor();
    const firstGroup = wrapper.findAll(".mut-group")[0];
    const toggle = firstGroup.find(".mut-group__toggle");
    expect(toggle.attributes("aria-expanded")).toBe("true");

    await toggle.trigger("click");
    expect(toggle.attributes("aria-expanded")).toBe("false");
    expect(firstGroup.classes()).not.toContain("is-open");
    expect((firstGroup.find(".mut-group__body").element as HTMLElement).style.display).toBe("none");

    await toggle.trigger("click");
    expect(toggle.attributes("aria-expanded")).toBe("true");
  });

  it("修改图层基础字段：ID、source、minzoom、maxzoom、comment", async () => {
    const ctx = createTestContext(groupedStyle());
    const wrapper = mountEditor(ctx, 1);

    await wrapper.find("[data-wd-key='layer-id']").setValue("buildings-renamed");
    expect(ctx.style.layers[1].id).toBe("buildings-renamed");

    await wrapper.find("[data-wd-key='layer-source']").setValue("roads");
    expect((ctx.style.layers[1] as any).source).toBe("roads");

    const minZoomRange = wrapper.find("[data-wd-key='min-zoom.input-range']");
    expect(minZoomRange.exists()).toBe(true);
    expect(minZoomRange.attributes()).toMatchObject({ min: "0", max: "24", step: "any", type: "range" });
    const maxZoomRange = wrapper.find("[data-wd-key='max-zoom.input-range']");
    expect(maxZoomRange.exists()).toBe(true);
    expect(maxZoomRange.attributes()).toMatchObject({ min: "0", max: "24", type: "range" });

    await wrapper.find("[data-wd-key='min-zoom.input-text']").setValue("5");
    expect((ctx.style.layers[1] as any).minzoom).toBe(5);

    await wrapper.find("[data-wd-key='max-zoom.input-text']").setValue("14");
    expect((ctx.style.layers[1] as any).maxzoom).toBe(14);

    await wrapper.find("[data-wd-key='layer-comment.input']").setValue("城市建筑");
    expect((ctx.style.layers[1] as any).metadata["maputnik:comment"]).toBe("城市建筑");

    await wrapper.find("[data-wd-key='layer-comment.input']").setValue("");
    // 清空备注后按 core 的 changeProperty 规则移除整个 metadata
    expect((ctx.style.layers[1] as any).metadata?.["maputnik:comment"]).toBeUndefined();
  });

  it("source 为 vector 且已抓取 vector_layers 时，source-layer 使用组合框自动补全", async () => {
    const ctx = createTestContext(groupedStyle());
    ctx.style.setSourceCatalog({
      ...ctx.style.sourceCatalog,
      roads: { ...(ctx.style.sourceCatalog.roads as any), layers: ["road", "rail"] },
    });
    const wrapper = mountEditor(ctx, 1);

    await wrapper.find("[data-wd-key='layer-source']").setValue("roads");
    const sourceLayer = wrapper.find("[data-wd-key='layer-source-layer']");
    expect(sourceLayer.element.tagName).toBe("INPUT");
    await sourceLayer.trigger("focus");
    const items = Array.from(sourceLayer.element.parentElement!.querySelectorAll(".maputnik-autocomplete-menu-item"))
      .map(item => item.textContent);
    expect(items).toEqual(["road", "rail"]);

    await sourceLayer.setValue("road");
    expect((ctx.style.layers[1] as any)["source-layer"]).toBe("road");
  });

  it("background 图层不显示 source / source-layer 字段", () => {
    const wrapper = mountEditor(createTestContext(groupedStyle()), 0);
    expect(wrapper.find("[data-wd-key='layer-source']").exists()).toBe(false);
    expect(wrapper.find("[data-wd-key='layer-source-layer']").exists()).toBe(false);
  });

  it("修改图层类型时调用 StyleService.changeLayerType 并重新生成分组", async () => {
    const ctx = createTestContext();
    const wrapper = mountEditor(ctx, 1);
    await wrapper.find("[data-wd-key='layer-type']").setValue("circle");
    expect(ctx.style.layers[1].type).toBe("circle");
    const titles = wrapper.findAll(".mut-group__title").map(node => node.text());
    expect(titles).toContain("绘制属性");
    expect(titles).toContain("布局属性");
  });

  it("头部操作：上移 / 下移 / 复制 / 隐藏 / 删除", async () => {
    const ctx = createTestContext();
    const wrapper = mountEditor(ctx, 1);

    await wrapper.find("[data-wd-key='layer-move-up']").trigger("click");
    expect(ctx.style.layers.map(layer => layer.id)).toEqual(["background", "pois", "buildings"]);
    expect(ctx.style.selectedLayerIndex).toBe(2);

    await wrapper.find("[data-wd-key='layer-move-down']").trigger("click");
    expect(ctx.style.layers.map(layer => layer.id)).toEqual(["background", "buildings", "pois"]);
    expect(ctx.style.selectedLayerIndex).toBe(1);

    await wrapper.find("[data-wd-key='layer-duplicate']").trigger("click");
    expect(ctx.style.layers.map(layer => layer.id)).toEqual(["background", "buildings-copy", "buildings", "pois"]);
    expect(ctx.style.selectedLayerIndex).toBe(1);
    expect(wrapper.find(".mut-layer-editor__title").text()).toBe("图层: 'buildings-copy'");

    const visButton = wrapper.find("[data-wd-key='layer-visibility']");
    expect(visButton.text()).toBe("隐藏图层");
    await visButton.trigger("click");
    expect((ctx.style.layers[1] as any).layout.visibility).toBe("none");
    expect(visButton.text()).toBe("显示图层");

    await wrapper.find("[data-wd-key='layer-delete']").trigger("click");
    expect(ctx.style.layers.map(layer => layer.id)).toEqual(["background", "buildings", "pois"]);
  });

  it("边界位置禁用上移 / 下移按钮", () => {
    const bottom = mountEditor(createTestContext(), 0);
    expect((bottom.find("[data-wd-key='layer-move-down']").element as HTMLButtonElement).disabled).toBe(true);
    expect((bottom.find("[data-wd-key='layer-move-up']").element as HTMLButtonElement).disabled).toBe(false);

    const top = mountEditor(createTestContext(), 2);
    expect((top.find("[data-wd-key='layer-move-up']").element as HTMLButtonElement).disabled).toBe(true);
    expect((top.find("[data-wd-key='layer-move-down']").element as HTMLButtonElement).disabled).toBe(false);
  });

  it("属性分组修改写回 StyleService，过滤器修改写回图层 filter", async () => {
    const ctx = createTestContext();
    const wrapper = mountEditor(ctx, 1);

    await wrapper.find("[data-wd-key='spec-field-input:fill-opacity']").setValue("0.4");
    expect((ctx.style.layers[1] as any).paint["fill-opacity"]).toBe(0.4);

    // 过滤器：为 pois 图层（索引 2）添加一条过滤器
    ctx.style.selectLayer(2);
    await wrapper.vm.$nextTick();
    expect((ctx.style.layers[2] as any).filter).toEqual(["==", "kind", "city"]);

    await wrapper.find("[data-wd-key='layer-filter-button']").trigger("click");
    expect((ctx.style.layers[2] as any).filter).toEqual(["all", ["==", "kind", "city"], ["==", "name", ""]]);
  });

  it("展示图层字段与属性的校验错误", () => {
    const ctx = createTestContext();
    ctx.style.changeLayerProperty(1, "paint", "fill-color", "not-a-color");
    const wrapper = mountEditor(ctx, 1);
    const errors = wrapper.findAll(".mut-field__error").map(node => node.text());
    expect(errors.length).toBeGreaterThan(0);
  });

  it("支持通过 ctx.ui.registerEditorGroup 附加插件分组，并按 when 条件显示", async () => {
    const ctx = createTestContext();
    const ExtGroup = defineComponent({
      props: { layerId: { type: String, default: "" } },
      template: "<div class='ext-group'>{{ layerId }}</div>",
    });
    ctx.ui.registerEditorGroup({
      id: "ext-info",
      title: "扩展信息",
      order: 5,
      when: layer => layer.type === "fill",
      component: ExtGroup,
      props: layer => ({ layerId: layer.id }),
    });
    const wrapper = mountEditor(ctx, 1);
    expect(wrapper.findAll(".mut-group__title").at(-1)?.text()).toBe("扩展信息");
    expect(wrapper.find(".ext-group").text()).toBe("buildings");

    ctx.style.selectLayer(2); // pois 是 circle 图层
    await wrapper.vm.$nextTick();
    expect(wrapper.find(".ext-group").exists()).toBe(false);
  });
});