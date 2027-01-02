import { describe, expect, it } from "vitest";
import { defineComponent, nextTick } from "vue";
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

  it("展示标题、Layer options 菜单触发按钮与按图层类型生成的折叠分组", () => {
    const wrapper = mountEditor();
    expect(wrapper.find(".mut-layer-editor__title").text()).toBe("图层：'buildings'");
    const menuButton = wrapper.find("[data-wd-key='skip-target-layer-editor']");
    expect(menuButton.element.tagName).toBe("BUTTON");
    expect(menuButton.attributes()).toMatchObject({
      id: "skip-target-layer-editor",
      "aria-label": "图层选项",
      "aria-haspopup": "listbox",
      "aria-expanded": "false",
    });
    expect(wrapper.find("[data-wd-key='layer-move-up']").exists()).toBe(false);
    const titles = wrapper.findAll(".mut-group__title").map(node => node.text());
    expect(titles).toEqual(["图层", "过滤器", "绘制属性", "布局属性", "JSON编辑器"]);
    expect(wrapper.find(".json-editor-stub").exists()).toBe(true);
    // 默认展开全部分组，分组头带 React 对齐的 data-wd-key
    expect(wrapper.findAll(".mut-group").every(group => group.classes().includes("is-open"))).toBe(true);
    expect(wrapper.findAll(".mut-group__toggle").map(node => node.attributes("data-wd-key"))).toEqual([
      "layer-editor-group:图层",
      "layer-editor-group:过滤器",
      "layer-editor-group:绘制属性",
      "layer-editor-group:布局属性",
      "layer-editor-group:JSON编辑器",
    ]);
  });

  it("JSON 编辑器拒绝数组或缺少 id/type 的图层对象，合法对象才提交", async () => {
    const ctx = createTestContext();
    const wrapper = mountEditor(ctx, 0);
    const originalLayer = ctx.style.layers[0];
    const editor = wrapper.findComponent({ name: "JsonCodeEditor" });
    expect(editor.exists()).toBe(true);

    editor.vm.$emit("update:modelValue", []);
    await nextTick();
    expect(ctx.style.layers[0]).toBe(originalLayer);
    expect(wrapper.find("[data-wd-key='layer-editor.json-error']").text()).toContain("图层 JSON 必须是包含字符串 id 和 type 的对象");

    editor.vm.$emit("update:modelValue", null);
    await nextTick();
    expect(ctx.style.layers[0]).toBe(originalLayer);
    expect(wrapper.find("[data-wd-key='layer-editor.json-error']").exists()).toBe(true);

    editor.vm.$emit("update:modelValue", { id: "background" });
    await nextTick();
    expect(ctx.style.layers[0]).toBe(originalLayer);

    editor.vm.$emit("update:modelValue", { id: "renamed-bg", type: "background", paint: { "background-color": "#000000" } });
    await nextTick();
    expect(ctx.style.layers[0]).toMatchObject({ id: "renamed-bg", type: "background", paint: { "background-color": "#000000" } });
    expect(wrapper.find("[data-wd-key='layer-editor.json-error']").exists()).toBe(false);
  });

  it("缺失 id 的图层显示未命名回退与内联必填错误，补齐 ID 后恢复", async () => {
    const ctx = createTestContext(ensureStyleValidity({
      version: 8,
      id: "missing-id-editor",
      sources: {},
      layers: [
        { type: "background" },
        { id: "ok", type: "background" },
      ],
    } as any));
    const wrapper = mountEditor(ctx, 0);
    expect(wrapper.find(".mut-layer-editor__title").text()).toBe("图层：未命名图层");
    const idField = wrapper.find("[data-wd-key='layer-editor.layer-id']");
    expect(idField.text()).toContain('缺少必填属性 "id"');
    const input = wrapper.find("[data-wd-key='layer-editor.layer-id.input']");
    expect((input.element as HTMLInputElement).value).toBe("");
    (input.element as HTMLInputElement).value = "fixed-bg";
    await input.trigger("change");
    await nextTick();
    expect((ctx.style.layers[0] as any).id).toBe("fixed-bg");
    expect(wrapper.find(".mut-layer-editor__title").text()).toBe("图层：'fixed-bg'");
  });

  it("缺失或未知 type 的图层显示未知类型占位项，选择类型后可修复", async () => {
    const ctx = createTestContext(ensureStyleValidity({
      version: 8,
      id: "missing-type-editor",
      sources: { places: { type: "geojson", data: { type: "FeatureCollection", features: [] } } },
      layers: [
        { id: "no-type" },
        { id: "unknown-type", type: "bogus", source: "places" },
      ],
    } as any));
    const wrapper = mountEditor(ctx, 0);
    const select = wrapper.find("[data-wd-key='layer-editor.layer-type.select']");
    expect((select.element as HTMLSelectElement).value).toBe("");
    expect(select.findAll("option").find(option => option.attributes("value") === "")?.text()).toBe("未知类型");
    expect(select.findAll("option").find(option => option.attributes("value") === "")?.attributes("disabled")).toBeDefined();
    expect(wrapper.find("[data-wd-key='layer-editor.layer-type']").text()).toContain('必须提供 "type" 或 "ref"');
    expect(wrapper.find("[data-wd-key='layer-editor.layer-source']").text()).toContain('缺少必填属性 "source"');

    await select.setValue("background");
    await nextTick();
    expect((ctx.style.layers[0] as any).type).toBe("background");
    expect((select.element as HTMLSelectElement).value).toBe("background");

    ctx.style.selectLayer(1);
    await nextTick();
    expect((select.element as HTMLSelectElement).value).toBe("");
    expect(select.findAll("option").find(option => option.attributes("value") === "")?.text()).toBe("未知类型");
  });

  it("非对象图层条目显示无效条目提示并可删除", async () => {
    const ctx = createTestContext(ensureStyleValidity({
      version: 8,
      id: "invalid-entry-editor",
      sources: {},
      layers: [null, { id: "ok", type: "background" }],
    } as any));
    const wrapper = mountEditor(ctx, 0);
    expect(wrapper.find(".mut-layer-editor__title").text()).toBe("图层：#0");
    const invalid = wrapper.find("[data-wd-key='layer-editor.invalid-entry']");
    expect(invalid.exists()).toBe(true);
    expect(invalid.text()).toContain("无效的图层条目");
    expect(invalid.text()).toContain("该图层条目不是 JSON 对象");
    expect(wrapper.find(".mut-group").exists()).toBe(false);
    await wrapper.find("[data-wd-key='layer-editor.invalid-delete']").trigger("click");
    await nextTick();
    expect(ctx.style.layers).toHaveLength(1);
    expect(wrapper.find("[data-wd-key='layer-editor.invalid-entry']").exists()).toBe(false);
    expect(wrapper.find(".mut-layer-editor__title").text()).toBe("图层：'ok'");
  });

  it("symbol 图层展示并切换常规布局分组中的 visibility", async () => {
    const ctx = createTestContext(ensureStyleValidity({
      version: 8,
      id: "symbol-visibility-test",
      sources: { places: { type: "geojson", data: { type: "FeatureCollection", features: [] } } },
      layers: [{ id: "labels", type: "symbol", source: "places", layout: {} }],
    } as any));
    const wrapper = mountEditor(ctx, 0);
    const field = wrapper.find("[data-wd-key='spec-field-container:visibility']");
    expect(field.exists()).toBe(true);
    expect(field.text()).toContain("显示");
    expect(field.text()).toContain("隐藏");

    const hideRadio = field.find("input[type='radio'][value='none']");
    await hideRadio.setValue(true);
    expect((ctx.style.layers[0].layout as any).visibility).toBe("none");

    const showRadio = field.find("input[type='radio'][value='visible']");
    await showRadio.setValue(true);
    expect((ctx.style.layers[0].layout as any).visibility).toBe("visible");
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

  it("切换选中图层时重置折叠分组；移动或重命名选中图层保持折叠状态", async () => {
    const ctx = createTestContext(groupedStyle());
    const wrapper = mountEditor(ctx, 1);
    const firstToggle = () => wrapper.findAll(".mut-group__toggle")[0];

    await firstToggle().trigger("click");
    expect(firstToggle().attributes("aria-expanded")).toBe("false");

    // 移动图层只改变索引，不触发显式切换选中图层，对应 React 保持 key 稳定
    ctx.style.moveLayer({ oldIndex: 1, newIndex: 2 });
    await nextTick();
    expect(ctx.style.layers.map(layer => layer.id)).toEqual(["background", "pois", "buildings"]);
    expect(firstToggle().attributes("aria-expanded")).toBe("false");

    // 重命名选中图层同样保持折叠状态
    ctx.style.renameLayer(2, "buildings-renamed");
    await nextTick();
    expect(wrapper.find(".mut-layer-editor__title").text()).toBe("图层：'buildings-renamed'");
    expect(firstToggle().attributes("aria-expanded")).toBe("false");

    // 显式切换到另一个图层时重建编辑器，所有分组恢复展开
    ctx.style.selectLayer(0);
    await nextTick();
    expect(wrapper.find(".mut-layer-editor__title").text()).toBe("图层：'background'");
    expect(firstToggle().attributes("aria-expanded")).toBe("true");
  });

  it("修改图层基础字段：ID、source、minzoom、maxzoom、comment", async () => {
    const ctx = createTestContext(groupedStyle());
    const wrapper = mountEditor(ctx, 1);

    await wrapper.find("[data-wd-key='layer-editor.layer-id.input']").setValue("buildings-renamed");
    expect(ctx.style.layers[1].id).toBe("buildings-renamed");

    await wrapper.find("[data-wd-key='layer-editor.layer-source'] input").setValue("roads");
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

  it("畸形 metadata 的备注显示为空，修改后写回干净对象并清空移除", async () => {
    const style = groupedStyle();
    (style.layers[1] as any).metadata = "bad";
    const ctx = createTestContext(style);
    const wrapper = mountEditor(ctx, 1);
    const textarea = wrapper.find("[data-wd-key='layer-comment.input']");
    expect((textarea.element as HTMLTextAreaElement).value).toBe("");
    await textarea.setValue("修复备注");
    expect((ctx.style.layers[1] as any).metadata).toEqual({ "maputnik:comment": "修复备注" });
    await wrapper.find("[data-wd-key='layer-comment.input']").setValue("");
    expect((ctx.style.layers[1] as any).metadata).toBeUndefined();

    const objectStyle = groupedStyle();
    (objectStyle.layers[1] as any).metadata = { "maputnik:comment": { bad: 1 } };
    const objectWrapper = mountEditor(createTestContext(objectStyle), 1);
    expect((objectWrapper.find("[data-wd-key='layer-comment.input']").element as HTMLTextAreaElement).value).toBe("");
  });

  it("source 为 vector 且已抓取 vector_layers 时，source-layer 使用组合框自动补全", async () => {
    const ctx = createTestContext(groupedStyle());
    ctx.style.setSourceCatalog({
      ...ctx.style.sourceCatalog,
      roads: { ...(ctx.style.sourceCatalog.roads as any), layers: ["road", "rail"] },
    });
    const wrapper = mountEditor(ctx, 1);

    await wrapper.find("[data-wd-key='layer-editor.layer-source'] input").setValue("roads");
    const sourceLayer = wrapper.find("[data-wd-key='layer-source-layer'] input");
    expect(sourceLayer.element.tagName).toBe("INPUT");
    await sourceLayer.trigger("focus");
    const items = Array.from(sourceLayer.element.parentElement!.querySelectorAll(".maputnik-autocomplete-menu-item"))
      .map(item => item.textContent);
    expect(items).toEqual(["road", "rail"]);

    await sourceLayer.setValue("road");
    expect((ctx.style.layers[1] as any)["source-layer"]).toBe("road");
  });

  it("heatmap 图层显示 source-layer 字段并可补齐 vector 源缺失的 source-layer", async () => {
    const ctx = createTestContext({
      version: 8,
      id: "heatmap-editor-test",
      sources: { roads: { type: "vector", url: "https://example.com/tiles.json" } },
      layers: [{ id: "heat", type: "heatmap", source: "roads" }],
    } as any);
    ctx.style.setSourceCatalog({
      ...ctx.style.sourceCatalog,
      roads: { ...(ctx.style.sourceCatalog.roads as any), layers: ["heat-points"], fields: {} },
    });
    const wrapper = mountEditor(ctx, 0);
    const field = wrapper.find("[data-wd-key='layer-source-layer']");
    expect(field.exists()).toBe(true);
    const input = field.find("input");
    await input.setValue("heat-points");
    expect((ctx.style.layers[0] as any)["source-layer"]).toBe("heat-points");
  });

  it("图层基础字段使用与 React 一致的 block/input data-wd-key 和语义角色", async () => {
    const wrapper = mountEditor(createTestContext(groupedStyle()), 1);
    const root = wrapper.find("[data-wd-key='layer-editor']");
    expect(root.attributes("role")).toBe("main");
    expect(root.attributes("aria-label")).toBe("图层编辑器");

    expect(wrapper.find("[data-wd-key='layer-editor.layer-id']").element.tagName).toBe("DIV");
    expect(wrapper.find("[data-wd-key='layer-editor.layer-id'] [data-wd-key='layer-editor.layer-id.input']").element.tagName).toBe("INPUT");
    expect(wrapper.find("[data-wd-key='layer-editor.layer-type']").element.tagName).toBe("DIV");
    expect(wrapper.find("[data-wd-key='layer-editor.layer-type'] [data-wd-key='layer-editor.layer-type.select']").element.tagName).toBe("SELECT");
    const typeOptions = wrapper.find("[data-wd-key='layer-editor.layer-type.select']").findAll("option");
    expect(typeOptions.find(option => option.attributes("value") === "background")?.text()).toBe("背景");
    expect(typeOptions.find(option => option.attributes("value") === "fill-extrusion")?.text()).toBe("三维填充");
    expect(wrapper.find("[data-wd-key='layer-editor.layer-source']").element.tagName).toBe("DIV");
    expect(wrapper.find("[data-wd-key='layer-editor.layer-source'] input").exists()).toBe(true);
    expect(wrapper.find("[data-wd-key='layer-editor.layer-source'] input").attributes("data-wd-key")).toBeUndefined();
    expect(wrapper.find("[data-wd-key='layer-source-layer']").element.tagName).toBe("DIV");
    expect(wrapper.find("[data-wd-key='layer-source-layer'] input").attributes("data-wd-key")).toBeUndefined();
    expect(wrapper.find("[data-wd-key='min-zoom']").exists()).toBe(true);
    expect(wrapper.find("[data-wd-key='max-zoom']").exists()).toBe(true);
    expect(wrapper.find("[data-wd-key='layer-comment']").exists()).toBe(true);

    expect(wrapper.find("[data-wd-key='layer-id']").exists()).toBe(false);
    expect(wrapper.find("[data-wd-key='layer-type']").exists()).toBe(false);
    expect(wrapper.find("[data-wd-key='layer-source']").exists()).toBe(false);
  });

  it("background 图层不显示 source / source-layer 字段", () => {
    const wrapper = mountEditor(createTestContext(groupedStyle()), 0);
    expect(wrapper.find("[data-wd-key='layer-editor.layer-source']").exists()).toBe(false);
    expect(wrapper.find("[data-wd-key='layer-source-layer']").exists()).toBe(false);
  });

  it("修改图层类型时调用 StyleService.changeLayerType 并重新生成分组", async () => {
    const ctx = createTestContext();
    const wrapper = mountEditor(ctx, 1);
    await wrapper.find("[data-wd-key='layer-editor.layer-type.select']").setValue("circle");
    expect(ctx.style.layers[1].type).toBe("circle");
    const titles = wrapper.findAll(".mut-group__title").map(node => node.text());
    expect(titles).toContain("绘制属性");
    expect(titles).toContain("布局属性");
  });

  it("Layer options 菜单包含删除 / 复制 / 隐藏 / 上移 / 下移并生效", async () => {
    const ctx = createTestContext();
    const wrapper = mountEditor(ctx, 1);
    const toggle = wrapper.find("[data-wd-key='skip-target-layer-editor']");

    async function openMenu() {
      if (toggle.attributes("aria-expanded") !== "true") await toggle.trigger("click");
      expect(toggle.attributes("aria-expanded")).toBe("true");
      return wrapper.find(".mut-more-menu__menu");
    }
    async function clickItem(key: string) {
      await openMenu();
      await wrapper.find(`[data-wd-key='${key}']`).trigger("click");
      expect(wrapper.find(".mut-more-menu__menu").exists()).toBe(false);
    }

    await openMenu();
    expect(wrapper.findAll(".mut-more-menu__menu [role='option']").map(node => node.text())).toEqual([
      "删除", "复制", "隐藏", "向上移动图层", "向下移动图层",
    ]);

    await clickItem("menu-move-layer-up");
    expect(ctx.style.layers.map(layer => layer.id)).toEqual(["background", "pois", "buildings"]);
    expect(ctx.style.selectedLayerIndex).toBe(2);

    await clickItem("menu-move-layer-down");
    expect(ctx.style.layers.map(layer => layer.id)).toEqual(["background", "buildings", "pois"]);
    expect(ctx.style.selectedLayerIndex).toBe(1);

    await clickItem("menu-duplicate-layer");
    expect(ctx.style.layers.map(layer => layer.id)).toEqual(["background", "buildings-copy", "buildings", "pois"]);
    expect(ctx.style.selectedLayerIndex).toBe(1);
    expect(wrapper.find(".mut-layer-editor__title").text()).toBe("图层：'buildings-copy'");

    await openMenu();
    expect(wrapper.find("[data-wd-key='menu-hide-layer']").text()).toBe("隐藏");
    await wrapper.find("[data-wd-key='menu-hide-layer']").trigger("click");
    expect((ctx.style.layers[1] as any).layout.visibility).toBe("none");

    await openMenu();
    expect(wrapper.find("[data-wd-key='menu-hide-layer']").text()).toBe("显示");
    await wrapper.find("[data-wd-key='menu-hide-layer']").trigger("click");
    expect((ctx.style.layers[1] as any).layout.visibility).toBe("visible");

    await clickItem("menu-delete-layer");
    expect(ctx.style.layers.map(layer => layer.id)).toEqual(["background", "buildings", "pois"]);
  });

  it("Layer options 支持键盘导航、跳过禁用项、Escape 与外部点击关闭", async () => {
    const ctx = createTestContext();
    const wrapper = mountEditor(ctx, 0); // 底层 background：Move layer down 禁用
    const toggle = wrapper.find("[data-wd-key='skip-target-layer-editor']");

    await toggle.trigger("keydown", { key: "Enter" });
    expect(toggle.attributes("aria-expanded")).toBe("true");
    expect(toggle.attributes("aria-activedescendant")).toContain("option-0");
    expect(wrapper.find("[data-wd-key='menu-delete-layer']").attributes("aria-selected")).toBe("true");

    await toggle.trigger("keydown", { key: "ArrowDown" });
    expect(wrapper.find("[data-wd-key='menu-duplicate-layer']").attributes("aria-selected")).toBe("true");
    await toggle.trigger("keydown", { key: "End" });
    // 菜单项顺序：delete(0) duplicate(1) hide(2) up(3) down(4 禁用)；End 高亮最后一个可用项
    expect(wrapper.find("[data-wd-key='menu-move-layer-up']").attributes("aria-selected")).toBe("true");
    expect(wrapper.find("[data-wd-key='menu-move-layer-down']").attributes("aria-disabled")).toBe("true");
    expect(wrapper.find("[data-wd-key='menu-move-layer-down']").attributes("aria-selected")).toBe("false");

    await toggle.trigger("keydown", { key: "Home" });
    expect(wrapper.find("[data-wd-key='menu-delete-layer']").attributes("aria-selected")).toBe("true");
    await toggle.trigger("keydown", { key: "ArrowUp" });
    // 向上从首项循环到最后一个可用项，跳过禁用的 Move layer down
    expect(wrapper.find("[data-wd-key='menu-move-layer-up']").attributes("aria-selected")).toBe("true");

    await toggle.trigger("keydown", { key: "Escape" });
    expect(toggle.attributes("aria-expanded")).toBe("false");
    expect(wrapper.find("[role='listbox']").exists()).toBe(false);

    // 禁用项点击不执行、不关闭菜单
    await toggle.trigger("keydown", { key: "ArrowDown" });
    await toggle.trigger("keydown", { key: "ArrowDown" });
    await wrapper.find("[data-wd-key='menu-move-layer-down']").trigger("click");
    expect(ctx.style.layers.map(layer => layer.id)).toEqual(["background", "buildings", "pois"]);
    expect(toggle.attributes("aria-expanded")).toBe("true");

    document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await wrapper.vm.$nextTick();
    expect(toggle.attributes("aria-expanded")).toBe("false");

    // Enter 执行当前高亮项：隐藏图层
    await toggle.trigger("keydown", { key: "ArrowDown" }); // 打开并高亮 delete
    await toggle.trigger("keydown", { key: "ArrowDown" }); // duplicate
    await toggle.trigger("keydown", { key: "ArrowDown" }); // hide
    await toggle.trigger("keydown", { key: "Enter" });
    expect((ctx.style.layers[0] as any).layout.visibility).toBe("none");
    expect(toggle.attributes("aria-expanded")).toBe("false");
  });

  it("边界位置禁用上移 / 下移菜单项", async () => {
    const bottom = mountEditor(createTestContext(), 0);
    await bottom.find("[data-wd-key='skip-target-layer-editor']").trigger("click");
    expect(bottom.find("[data-wd-key='menu-move-down-layer']").exists()).toBe(false);
    expect(bottom.find("[data-wd-key='menu-move-layer-down']").attributes("aria-disabled")).toBe("true");
    expect(bottom.find("[data-wd-key='menu-move-layer-up']").attributes("aria-disabled")).toBeUndefined();

    const top = mountEditor(createTestContext(), 2);
    await top.find("[data-wd-key='skip-target-layer-editor']").trigger("click");
    expect(top.find("[data-wd-key='menu-move-layer-up']").attributes("aria-disabled")).toBe("true");
    expect(top.find("[data-wd-key='menu-move-layer-down']").attributes("aria-disabled")).toBeUndefined();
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

  it("支持按属性筛选：自动展开分组、只保留命中字段、无匹配提示并可清除", async () => {
    const wrapper = mountEditor();
    const input = wrapper.find("[data-wd-key='layer-editor-property-filter']");
    expect(input.exists()).toBe(true);

    // 先手动折叠绘制属性，筛选时应自动展开；清空后恢复原折叠状态
    await wrapper.find("[data-wd-key='layer-editor-group:绘制属性']").trigger("click");
    expect(wrapper.find("[data-wd-key='layer-editor-group:绘制属性']").attributes("aria-expanded")).toBe("false");

    await input.setValue("fill-color");
    expect(wrapper.find("[data-wd-key='layer-editor-group:过滤器']").exists()).toBe(false);
    expect(wrapper.find("[data-wd-key='layer-editor-group:布局属性']").exists()).toBe(false);
    expect(wrapper.find("[data-wd-key='layer-editor-group:绘制属性']").attributes("aria-expanded")).toBe("true");
    expect(wrapper.find("[data-wd-key='layer-editor-group:绘制属性']").attributes("disabled")).toBeDefined();
    expect(wrapper.find("[data-wd-key='spec-field-input:fill-color']").exists()).toBe(true);
    expect(wrapper.find("[data-wd-key='spec-field-input:fill-opacity']").exists()).toBe(false);
    // 按英文属性名筛选时展示原始 key 提示并高亮命中；中文标签不误高亮
    const fillColorField = wrapper.find("[data-wd-key='spec-field-container:fill-color']");
    expect(fillColorField.find(".mut-field__key").text()).toBe("fill-color");
    expect(fillColorField.find(".mut-field__key mark").text()).toBe("fill-color");
    expect(fillColorField.find(".mut-field__label-text mark").exists()).toBe(false);

    // 中文标签匹配属性并高亮标签文字
    await input.setValue("颜色");
    expect(wrapper.find("[data-wd-key='spec-field-input:fill-color']").exists()).toBe(true);
    expect(wrapper.find("[data-wd-key='spec-field-input:fill-opacity']").exists()).toBe(false);
    expect(fillColorField.find(".mut-field__label-text mark").text()).toContain("颜色");

    // 基础信息字段：按关键字 zoom 只保留 minzoom/maxzoom
    await input.setValue("zoom");
    expect(wrapper.findAll(".mut-group__title").map(node => node.text())).toEqual(["图层"]);
    expect(wrapper.find("[data-wd-key='min-zoom']").exists()).toBe(true);
    expect(wrapper.find("[data-wd-key='max-zoom']").exists()).toBe(true);
    expect(wrapper.find("[data-wd-key='layer-editor.layer-id']").exists()).toBe(false);
    expect(wrapper.find("[data-wd-key='layer-editor.layer-type']").exists()).toBe(false);
    expect(wrapper.find("[data-wd-key='layer-source-layer']").exists()).toBe(false);
    expect(wrapper.find("[data-wd-key='layer-comment']").exists()).toBe(false);

    // 分组标题匹配时保留整组属性并高亮标题
    await input.setValue("绘制");
    expect(wrapper.findAll(".mut-group__title").map(node => node.text())).toEqual(["绘制属性"]);
    expect(wrapper.find(".mut-group__title mark").text()).toBe("绘制");
    expect(wrapper.find("[data-wd-key='spec-field-input:fill-color']").exists()).toBe(true);
    expect(wrapper.find("[data-wd-key='spec-field-input:fill-opacity']").exists()).toBe(true);

    // 无匹配提示与清除
    await input.setValue("zzz-no-such-property");
    expect(wrapper.find(".mut-layer-editor__no-matches").text()).toContain("没有匹配的属性");
    expect(wrapper.findAll(".mut-group")).toHaveLength(0);
    await wrapper.find("[data-wd-key='layer-editor-property-filter-reset']").trigger("click");
    expect((input.element as HTMLInputElement).value).toBe("");
    expect(wrapper.findAll(".mut-group__title").map(node => node.text())).toEqual(["图层", "过滤器", "绘制属性", "布局属性", "JSON编辑器"]);
    expect(wrapper.find("[data-wd-key='layer-editor-group:绘制属性']").attributes("aria-expanded")).toBe("false");
    expect(wrapper.find(".mut-field__key").exists()).toBe(false);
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