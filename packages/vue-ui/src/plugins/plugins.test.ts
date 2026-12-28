import { describe, expect, it } from "vitest";
import { layerListPlugin, layerEditorPlugin } from "../index";
import { createTestContext } from "../test-utils";
import LayerList from "../components/LayerList.vue";
import LayerEditor from "../components/LayerEditor.vue";

describe("Cordis UI 插件", () => {
  it("layerListPlugin 把图层列表注册到左侧面板，卸载插件时自动移除", () => {
    const ctx = createTestContext();
    const fork = ctx.plugin(layerListPlugin);

    const left = ctx.ui.panelsIn("left");
    expect(left).toHaveLength(1);
    expect(left[0].id).toBe("layers");
    expect(left[0].component).toBe(LayerList);

    fork.dispose();
    expect(ctx.ui.panelsIn("left")).toHaveLength(0);
  });

  it("layerEditorPlugin 把图层编辑器注册到中间面板，卸载插件时自动移除", () => {
    const ctx = createTestContext();
    const fork = ctx.plugin(layerEditorPlugin);

    const center = ctx.ui.panelsIn("center");
    expect(center).toHaveLength(1);
    expect(center[0].id).toBe("layer-editor");
    expect(center[0].component).toBe(LayerEditor);

    fork.dispose();
    expect(ctx.ui.panelsIn("center")).toHaveLength(0);
  });

  it("多个插件面板按 order 排序", () => {
    const ctx = createTestContext();
    const Dummy = { template: "<div />" };
    ctx.plugin(layerEditorPlugin);
    ctx.ui.registerPanel({ id: "second", area: "center", title: "第二", order: 30, component: Dummy });
    ctx.ui.registerPanel({ id: "first", area: "center", title: "第一", order: 10, component: Dummy });
    expect(ctx.ui.panelsIn("center").map(panel => panel.id)).toEqual(["first", "layer-editor", "second"]);
  });

  it("UiService 各类扩展点注册后返回的注销函数可重复安全调用", () => {
    const ctx = createTestContext();
    const Dummy = { template: "<div />" };
    const offPreset = ctx.ui.registerExpressionPreset({ id: "p", title: "P", build: () => ["literal", 1] });
    const offGroup = ctx.ui.registerEditorGroup({ id: "g", title: "G", component: Dummy });
    const offToolbar = ctx.ui.registerToolbarItem({ id: "t", title: "T", component: Dummy });

    expect(ctx.ui.expressionPresets).toHaveLength(1);
    expect(ctx.ui.editorGroups).toHaveLength(1);
    expect(ctx.ui.toolbarItems).toHaveLength(1);

    offPreset();
    offPreset();
    offGroup();
    offToolbar();
    expect(ctx.ui.expressionPresets).toHaveLength(0);
    expect(ctx.ui.editorGroups).toHaveLength(0);
    expect(ctx.ui.toolbarItems).toHaveLength(0);
  });
});