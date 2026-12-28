import type { Plugin } from "cordis";
import type { FieldSpec } from "@maputnik/core";

/**
 * 示例 Cordis 插件：通过 `ctx.ui.registerExpressionPreset` 给表达式面板增加快捷预设。
 * 演示“逻辑（预设生成函数）与 UI（ExpressionProperty 的预设按钮区）分离”的扩展方式：
 * 插件只提供 build(fieldSpec) 纯函数，任何表达式输入框都会自动展示这些预设。
 */
export const expressionPresetsPlugin: Plugin.Object = {
  name: "maputnik-expression-presets",
  inject: ["ui"],
  apply(ctx) {
    ctx.effect(() => ctx.ui.registerExpressionPreset({
      id: "zoom-ramp",
      title: "随缩放渐变",
      description: "数字属性从 z10 到 z16 线性变化；颜色属性从默认色过渡到白色",
      build: (fieldSpec: FieldSpec) => {
        const fallback = fieldSpec.default;
        if (fieldSpec.type === "number") {
          const base = typeof fallback === "number" ? fallback : 0;
          return ["interpolate", ["linear"], ["zoom"], 10, base, 16, base + 1];
        }
        if (fieldSpec.type === "color") {
          return ["interpolate", ["linear"], ["zoom"], 10, fallback ?? "#000000", 16, "#ffffff"];
        }
        return ["literal", fallback];
      },
    }));

    ctx.effect(() => ctx.ui.registerExpressionPreset({
      id: "match-kind",
      title: "按 kind 匹配",
      description: "根据要素的 kind 属性返回不同的颜色",
      build: (fieldSpec: FieldSpec) => [
        "match",
        ["get", "kind"],
        "road",
        "#f59e0b",
        "water",
        "#3b82f6",
        "park",
        "#22c55e",
        fieldSpec.type === "color" ? fieldSpec.default ?? "#64748b" : "#64748b",
      ],
    }));

    ctx.effect(() => ctx.ui.registerExpressionPreset({
      id: "get-name",
      title: "读取 name 字段",
      description: "直接返回要素的 name 属性",
      build: () => ["get", "name"],
    }));
  },
};