import type { Plugin } from "cordis";
import { findDefaultFromSpec } from "@maputnik/core";
import type { FieldSpec } from "@maputnik/core";

/**
 * 示例 Cordis 插件：通过 `ctx.ui.registerExpressionPreset` 给表达式面板增加快捷预设。
 * 演示“逻辑（预设生成函数）与 UI（ExpressionProperty 的预设按钮区）分离”的扩展方式：
 * 插件只提供 build(fieldSpec) 纯函数，任何表达式输入框都会自动展示这些预设。
 * 每个预设通过 supports 只对兼容的属性类型显示，生成值始终满足该属性的类型与取值范围。
 */
export const expressionPresetsPlugin: Plugin.Object = {
  name: "maputnik-expression-presets",
  inject: ["ui"],
  apply(ctx) {
    ctx.effect(() => ctx.ui.registerExpressionPreset({
      id: "zoom-ramp",
      title: "随缩放渐变",
      description: "数字属性从 z10 到 z16 线性变化；颜色属性从默认色过渡到白色",
      supports: (fieldSpec: FieldSpec) => fieldSpec.type === "number" || fieldSpec.type === "color",
      build: (fieldSpec: FieldSpec) => {
        const fallback = findDefaultFromSpec(fieldSpec);
        if (fieldSpec.type === "number") {
          const base = typeof fieldSpec.default === "number" ? fieldSpec.default : 0;
          const min = typeof fieldSpec.minimum === "number" ? fieldSpec.minimum : undefined;
          const max = typeof fieldSpec.maximum === "number" ? fieldSpec.maximum : undefined;
          const clamp = (value: number) => Math.max(
            min ?? Number.NEGATIVE_INFINITY,
            Math.min(max ?? Number.POSITIVE_INFINITY, value),
          );
          const start = clamp(base);
          let end = clamp(base + 1);
          if (start === end) end = clamp(base - 1);
          return ["interpolate", ["linear"], ["zoom"], 10, start, 16, end];
        }
        if (fieldSpec.type === "color") {
          const color = typeof fieldSpec.default === "string" ? fieldSpec.default : "#000000";
          return ["interpolate", ["linear"], ["zoom"], 10, color, 16, "#ffffff"];
        }
        return ["literal", fallback];
      },
    }));

    ctx.effect(() => ctx.ui.registerExpressionPreset({
      id: "match-kind",
      title: "按 kind 匹配",
      description: "根据要素的 kind 属性返回不同的颜色",
      supports: (fieldSpec: FieldSpec) => fieldSpec.type === "color" && fieldSpec["property-type"] === "data-driven",
      build: (fieldSpec: FieldSpec) => [
        "match",
        ["get", "kind"],
        "road",
        "#f59e0b",
        "water",
        "#3b82f6",
        "park",
        "#22c55e",
        fieldSpec.type === "color" && typeof fieldSpec.default === "string" ? fieldSpec.default : "#64748b",
      ],
    }));

    ctx.effect(() => ctx.ui.registerExpressionPreset({
      id: "get-name",
      title: "读取 name 字段",
      description: "直接返回要素的 name 属性",
      supports: (fieldSpec: FieldSpec) => fieldSpec["property-type"] === "data-driven",
      build: () => ["get", "name"],
    }));
  },
};
