import { describe, expect, it } from "vitest";
import {
  buildDirtyStyle,
  collectLayerErrors,
  mapValidationErrors,
  unsetPath,
  validateStyle,
} from "./validate";
import { ensureStyleValidity } from "./style";
import type { StyleSpecificationWithId } from "./types";

function makeStyle(layers: any[], sources: any = {}): StyleSpecificationWithId {
  return ensureStyleValidity({
    version: 8,
    id: "test",
    sources,
    layers,
  } as any);
}

describe("validate 纯逻辑", () => {
  it("合法样式没有错误", () => {
    const style = makeStyle([
      { id: "bg", type: "background", paint: { "background-color": "#fff" } },
    ]);
    const { errors, validationErrors } = validateStyle(style);
    expect(errors).toEqual([]);
    expect(validationErrors).toEqual([]);
  });

  it("映射图层属性错误（paint.fill-color）", () => {
    const style = makeStyle([
      { id: "f", type: "fill", source: "s", paint: { "fill-color": 123 } },
    ], { s: { type: "geojson", data: {} } });
    const { errors, validationErrors } = validateStyle(style);
    expect(validationErrors.length).toBeGreaterThan(0);
    const fillErr = errors.find(e => e.parsed?.data.key === "paint.fill-color");
    expect(fillErr).toBeTruthy();
    expect(fillErr!.parsed!.data.index).toBe(0);
    expect(collectLayerErrors(errors, 0)["paint.fill-color"].message).toBeTruthy();
    expect(collectLayerErrors(errors, 1)).toEqual({});
  });

  it("映射 source not found 与重复空 id", () => {
    const style = makeStyle([
      { id: "", type: "fill", source: "missing" },
      { id: "", type: "fill", source: "missing" },
    ]);
    const { errors } = validateStyle(style);
    expect(errors.some(e => e.parsed?.data.key === "source" && e.parsed.data.index === 0)).toBe(true);
    expect(errors.some(e => e.parsed?.data.key === "id" && e.parsed.data.index === 1)).toBe(true);
  });

  it("state 与 font-faces 自有 constructor 键不触发样式规范误判，同时保留真实错误", () => {
    const style: any = ensureStyleValidity({
      version: 8,
      id: "test",
      sources: {},
      layers: [],
      state: {
        ["__proto__"]: { default: 1 },
        constructor: { default: 2 },
        primary: { default: "#fff" },
      },
      "font-faces": {
        constructor: "https://example.com/constructor.ttf",
        Good: [{ url: "https://example.com/good.ttf", "unicode-range": ["U+0-FF"] }],
      },
    } as any);
    expect(validateStyle(style).validationErrors).toEqual([]);

    // 非对象 state 仍需报错
    const badState: any = { ...style, state: [] };
    expect(validateStyle(badState).validationErrors.some(e => e.message.startsWith("state: object expected"))).toBe(true);

    // 被改名的 constructor 字体项仍按 font-faces 规则校验，错误路径还原为 constructor
    const badFont: any = {
      ...style,
      "font-faces": {
        constructor: { invalid: true },
        Good: [{ url: "https://example.com/good.ttf", "unicode-range": ["U+0-FF"] }],
      },
    };
    const messages = validateStyle(badFont).validationErrors.map(e => e.message);
    expect(messages.some(m => m === "font-faces.constructor: string or array expected, object found")).toBe(true);
  });

  it("mapValidationErrors 保留未解析的原始消息", () => {
    const mapped = mapValidationErrors(undefined, [{ message: "something else" }]);
    expect(mapped).toEqual([{ message: "something else" }]);
  });

  it("unsetPath 支持嵌套数组路径", () => {
    const obj: any = { layers: [{ filter: ["all", ["==", "a", 1]] }] };
    unsetPath(obj, "layers[0].filter");
    expect(obj.layers[0]).not.toHaveProperty("filter");
  });

  it("buildDirtyStyle 移除校验失败的属性路径", () => {
    const style = makeStyle([
      { id: "f", type: "fill", source: "s", paint: { "fill-color": 123 } },
    ], { s: { type: "geojson", data: {} } });
    const { validationErrors } = validateStyle(style);
    const dirty = buildDirtyStyle(style, validationErrors)!;
    expect(dirty).toBeTruthy();
    expect((dirty.layers[0] as any).paint).not.toHaveProperty("fill-color");
    // 原样式不受影响
    expect((style.layers[0] as any).paint["fill-color"]).toBe(123);
    expect(buildDirtyStyle(style, [])).toBeUndefined();
  });
});