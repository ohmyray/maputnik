import { describe, expect, it } from "vitest";
import LayerList from "./LayerList.vue";
import { createTestContext, mountWithCordis } from "../test-utils";
import { createEmptyStyle } from "@maputnik/core";

describe("LayerList", () => {
  it("按渲染顺序反向展示图层（最上层在前），带图层数量徽标", () => {
    const wrapper = mountWithCordis(LayerList, createTestContext());
    const ids = wrapper.findAll(".mut-layer-item__id").map(node => node.text());
    expect(ids).toEqual(["pois", "buildings", "background"]);
    expect(wrapper.find(".mut-panel-header .mut-badge").text()).toBe("3");
    expect(wrapper.findAll(".mut-layer-item").map(row => row.attributes("data-layer-index"))).toEqual(["2", "1", "0"]);
  });

  it("点击图层项选中对应图层并高亮", async () => {
    const ctx = createTestContext();
    const wrapper = mountWithCordis(LayerList, ctx);
    expect(ctx.style.selectedLayerIndex).toBe(0);

    const rows = wrapper.findAll(".mut-layer-item");
    // 第二行是 buildings（索引 1）
    await rows[1].find(".mut-layer-item__main").trigger("click");
    expect(ctx.style.selectedLayerIndex).toBe(1);
    expect(rows[1].classes()).toContain("is-selected");
    expect(rows[1].attributes("data-selected")).toBe("true");

    // 第一行是最顶层 pois（索引 2）
    await rows[0].find(".mut-layer-item__main").trigger("click");
    expect(ctx.style.selectedLayerIndex).toBe(2);
  });

  it("点击可见性按钮切换图层 layout.visibility", async () => {
    const ctx = createTestContext();
    const wrapper = mountWithCordis(LayerList, ctx);
    const backgroundRow = wrapper.find("[data-layer-index='0']");
    const visButton = backgroundRow.find(".mut-layer-item__vis");
    expect(visButton.text()).toBe("◉");

    await visButton.trigger("click");
    expect((ctx.style.layers[0] as any).layout.visibility).toBe("none");
    expect(visButton.text()).toBe("◌");
    expect(visButton.classes()).toContain("is-hidden");

    await visButton.trigger("click");
    expect((ctx.style.layers[0] as any).layout.visibility).toBe("visible");
    expect(visButton.text()).toBe("◉");
  });

  it("通过类型下拉添加图层并自动选中新图层", async () => {
    const ctx = createTestContext();
    const wrapper = mountWithCordis(LayerList, ctx);
    const select = wrapper.find("[data-wd-key='layer-type-select']");
    expect((select.element as HTMLSelectElement).value).toBe("fill");

    await wrapper.find("[data-wd-key='layer-add']").trigger("click");
    expect(ctx.style.layers).toHaveLength(4);
    expect(ctx.style.layers[3].id).toBe("new-fill");
    expect(ctx.style.selectedLayerIndex).toBe(3);
    expect(wrapper.findAll(".mut-layer-item__id")[0].text()).toBe("new-fill");

    await select.setValue("circle");
    await wrapper.find("[data-wd-key='layer-add']").trigger("click");
    expect(ctx.style.layers).toHaveLength(5);
    expect(ctx.style.layers[4].id).toBe("new-circle");
    expect(ctx.style.layers[4].type).toBe("circle");
    // 自动从可用 source 中选择，并取首个 vector_layers 作为 source-layer（geojson 没有图层）
    expect((ctx.style.layers[4] as any).source).toBe("places");
  });

  it("图层存在校验错误时显示错误数量徽标", async () => {
    const ctx = createTestContext();
    ctx.style.changeLayerProperty(1, "paint", "fill-color", "not-a-color");
    const wrapper = mountWithCordis(LayerList, ctx);
    const badRow = wrapper.find("[data-layer-index='1']");
    const badge = badRow.find(".mut-layer-item__errors");
    expect(badge.exists()).toBe(true);
    expect(badge.text()).toMatch(/^! \d+$/);
    expect(wrapper.find("[data-layer-index='0'] .mut-layer-item__errors").exists()).toBe(false);
  });

  it("空样式时显示空状态提示", () => {
    const ctx = createTestContext(createEmptyStyle());
    const wrapper = mountWithCordis(LayerList, ctx);
    expect(wrapper.find(".mut-layer-list__items").exists()).toBe(false);
    expect(wrapper.find(".mut-empty").text()).toContain("还没有图层");
    expect(wrapper.find(".mut-panel-header .mut-badge").text()).toBe("0");
  });
});