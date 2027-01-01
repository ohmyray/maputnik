import { describe, expect, it } from "vitest";
import ExpressionProperty from "./ExpressionProperty.vue";
import { createTestContext, mountWithCordis } from "../test-utils";

const fieldSpec = { type: "color", default: "#000000", doc: "填充颜色" };
const JsonCodeEditorStub = { name: "JsonCodeEditor", props: ["modelValue", "lintType", "fieldSpec"], template: "<div class='json-editor-stub' />" };

function mountExpression(ctx = createTestContext(), props: Record<string, unknown> = {}) {
  return mountWithCordis(ExpressionProperty, ctx, {
    props: {
      fieldName: "fill-color",
      fieldType: "paint",
      fieldSpec,
      modelValue: ["get", "kind"],
      ...props,
    },
    stubs: { JsonCodeEditor: JsonCodeEditorStub },
  });
}

describe("ExpressionProperty", () => {
  it("展示属性标签、代码编辑器与删除按钮", () => {
    const wrapper = mountExpression();
    expect(wrapper.find(".mut-field__label").text()).toContain("颜色");
    expect(wrapper.find(".json-editor-stub").exists()).toBe(true);
    expect(wrapper.find("[data-wd-key='delete-expression'] [data-icon='x']").exists()).toBe(true);
    // 未开启 undoable 时不展示撤销按钮
    expect(wrapper.find("[data-wd-key='undo-expression']").exists()).toBe(false);
  });

  it("代码编辑器更新时透传 update:modelValue", () => {
    const wrapper = mountExpression();
    wrapper.findComponent(JsonCodeEditorStub).vm.$emit("update:modelValue", ["literal", "#fff"]);
    expect(wrapper.emitted("update:modelValue")![0]).toEqual([["literal", "#fff"]]);
  });

  it("点击删除 / 撤销按钮派发对应事件，undoable 且 canUndo=false 时撤销按钮禁用", async () => {
    const wrapper = mountExpression(createTestContext(), { undoable: true, canUndo: false });
    const undo = wrapper.find("[data-wd-key='undo-expression']");
    expect(undo.find("[data-icon='rotate-ccw']").exists()).toBe(true);
    expect((undo.element as HTMLButtonElement).disabled).toBe(true);

    await wrapper.find("[data-wd-key='delete-expression']").trigger("click");
    expect(wrapper.emitted("delete")).toHaveLength(1);

    const enabled = mountExpression(createTestContext(), { undoable: true, canUndo: true });
    await enabled.find("[data-wd-key='undo-expression']").trigger("click");
    expect(enabled.emitted("undo")).toHaveLength(1);
  });

  it("按 `fieldType.fieldName` 读取并展示对应错误信息", () => {
    const wrapper = mountExpression(createTestContext(), {
      errors: { "paint.fill-color": { message: "expression type mismatch" } },
    });
    expect(wrapper.find(".mut-field__error").text()).toBe("expression type mismatch");
  });

  it("渲染 Cordis 插件注册的表达式预设，点击后按 fieldSpec 生成表达式", async () => {
    const ctx = createTestContext();
    const unregister = ctx.ui.registerExpressionPreset({
      id: "get-name",
      title: "按 name 字段",
      description: "get 表达式示例",
      build: (spec: any) => ["get", "name", { type: spec.type }],
    });
    const wrapper = mountExpression(ctx);
    const chips = wrapper.findAll(".mut-expression-presets .mut-chip");
    expect(chips).toHaveLength(1);
    expect(chips[0].text()).toBe("按 name 字段");

    await chips[0].trigger("click");
    expect(wrapper.emitted("update:modelValue")![0]).toEqual([["get", "name", { type: "color" }]]);

    // 注销预设后响应式移除
    unregister();
    await wrapper.vm.$nextTick();
    expect(wrapper.findAll(".mut-expression-presets .mut-chip")).toHaveLength(0);
  });

  it("没有注册预设时不渲染预设区域", () => {
    const wrapper = mountExpression();
    expect(wrapper.find(".mut-expression-presets").exists()).toBe(false);
  });

  it("只渲染 supports 返回 true 的表达式预设", async () => {
    const ctx = createTestContext();
    ctx.ui.registerExpressionPreset({
      id: "color-only",
      title: "仅颜色",
      supports: (spec: any) => spec.type === "color",
      build: () => ["literal", "#fff"],
    });
    ctx.ui.registerExpressionPreset({
      id: "number-only",
      title: "仅数字",
      supports: (spec: any) => spec.type === "number",
      build: () => ["literal", 1],
    });
    const wrapper = mountExpression(ctx);
    const chips = wrapper.findAll(".mut-expression-presets .mut-chip");
    expect(chips.map(chip => chip.text())).toEqual(["仅颜色"]);
  });
});