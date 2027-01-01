import { describe, expect, it } from "vitest";
import { validateStyle } from "@maputnik/core";
import type { FieldSpec } from "@maputnik/core";
import { expressionPresetsPlugin } from "./expression-presets";

function collectPresets() {
  const presets: any[] = [];
  const ctx = {
    effect: (fn: () => void) => fn(),
    ui: {
      registerExpressionPreset: (preset: any) => {
        presets.push(preset);
        return () => {};
      },
    },
  };
  (expressionPresetsPlugin as any).apply(ctx);
  const byId: Record<string, any> = Object.fromEntries(presets.map(preset => [preset.id, preset]));
  return byId;
}

function validatePaint(layer: any) {
  return validateStyle({
    version: 8,
    sources: { s: { type: "geojson", data: { type: "FeatureCollection", features: [] } } },
    layers: [layer],
  });
}

const numberSpec = {
  type: "number",
  default: 1,
  minimum: 0,
  maximum: 1,
  "property-type": "data-driven",
} as unknown as FieldSpec;
const dataDrivenColorSpec = {
  type: "color",
  default: "#102030",
  "property-type": "data-driven",
} as FieldSpec;
const dataConstantColorSpec = {
  type: "color",
  default: "#000000",
  "property-type": "data-constant",
} as FieldSpec;

describe("expression-presets", () => {
  it("数值渐变把输出限制在 minimum/maximum 范围内", () => {
    const presets = collectPresets();
    const expression = presets["zoom-ramp"].build(numberSpec);
    expect(expression).toEqual(["interpolate", ["linear"], ["zoom"], 10, 1, 16, 0]);
    const { errors, validationErrors } = validatePaint({
      id: "water",
      type: "fill",
      source: "s",
      paint: { "fill-opacity": expression },
    });
    expect(errors).toEqual([]);
    expect(validationErrors).toEqual([]);
  });

  it("只对 data-driven 颜色属性提供依赖要素属性的预设", () => {
    const presets = collectPresets();
    expect(presets["zoom-ramp"].supports(numberSpec)).toBe(true);
    expect(presets["zoom-ramp"].supports(dataDrivenColorSpec)).toBe(true);
    expect(presets["match-kind"].supports(numberSpec)).toBe(false);
    expect(presets["match-kind"].supports(dataDrivenColorSpec)).toBe(true);
    expect(presets["match-kind"].supports(dataConstantColorSpec)).toBe(false);
    expect(presets["get-name"].supports(dataDrivenColorSpec)).toBe(true);
    expect(presets["get-name"].supports(dataConstantColorSpec)).toBe(false);

    for (const id of ["zoom-ramp", "match-kind", "get-name"]) {
      const expression = presets[id].build(dataDrivenColorSpec);
      const { errors, validationErrors } = validatePaint({
        id: "water",
        type: "fill",
        source: "s",
        paint: { "fill-color": expression },
      });
      expect({ id, errors, validationErrors }).toEqual({ id, errors: [], validationErrors: [] });
    }
  });

  it("常量颜色属性只保留基于 zoom 的预设且校验通过", () => {
    const presets = collectPresets();
    const supported = Object.values(presets).filter(preset => preset.supports(dataConstantColorSpec));
    expect(supported.map(preset => preset.id)).toEqual(["zoom-ramp"]);
    const { errors, validationErrors } = validatePaint({
      id: "background",
      type: "background",
      paint: { "background-color": supported[0].build(dataConstantColorSpec) },
    });
    expect(errors).toEqual([]);
    expect(validationErrors).toEqual([]);
  });
});
