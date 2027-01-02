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

  it("嵌套校验错误路径归一化到字段 key 并保留子路径", () => {
    const mapped = mapValidationErrors(undefined, [
      { message: "layers[1].layout.text-size.stops[0][0]: number expected, string found" },
      { message: 'layers[0].paint.fill-opacity[3][1]: Unknown variable "y".' },
      { message: 'layers[0].filter[1][0]: Unknown expression "bogus".' },
    ]);
    expect(mapped[0].parsed).toEqual({
      type: "layer",
      data: {
        index: 1,
        key: "layout.text-size",
        message: "stops[0][0]: number expected, string found",
      },
    });
    expect(mapped[1].parsed).toEqual({
      type: "layer",
      data: {
        index: 0,
        key: "paint.fill-opacity",
        message: '[3][1]: Unknown variable "y".',
      },
    });
    expect(mapped[2].parsed).toEqual({
      type: "layer",
      data: {
        index: 0,
        key: "filter[1]",
        message: '[0]: Unknown expression "bogus".',
      },
    });
    expect(mapped[0].message).toBe("layers[1].layout.text-size.stops[0][0]: number expected, string found");
  });

  it("同一字段的多个嵌套错误按子路径合并，重复消息只保留一次", () => {
    const mapped = mapValidationErrors(undefined, [
      { message: "layers[0].layout.text-size.stops[0][0]: number expected, string found" },
      { message: "layers[0].layout.text-size.stops[1][0]: number expected, string found\nIf you intended to use a categorical function, specify `\"type\": \"categorical\"`." },
      { message: "layers[0].layout.text-size.stops[1][0]: number expected, string found\nIf you intended to use a categorical function, specify `\"type\": \"categorical\"`." },
      { message: 'layers[0].filter[1][0]: Unknown expression "bogus".' },
      { message: 'layers[0].filter[1][1]: Unknown expression "other".' },
      { message: 'layers[0].filter[1][1]: Unknown expression "other".' },
    ]);
    const errors = collectLayerErrors(mapped, 0);
    expect(errors["layout.text-size"].message).toBe(
      "stops[0][0]: number expected, string found\nstops[1][0]: number expected, string found\nIf you intended to use a categorical function, specify `\"type\": \"categorical\"`.",
    );
    expect(errors["filter[1]"].message).toBe('[0]: Unknown expression "bogus".\n[1]: Unknown expression "other".');
  });

  it("mapValidationErrors 保留未解析的原始消息", () => {
    const mapped = mapValidationErrors(undefined, [{ message: "something else" }]);
    expect(mapped).toEqual([{ message: "something else" }]);
  });

  it("畸形图层根级错误映射到图层与必填字段，校验不崩溃", () => {
    const style = makeStyle([
      null,
      { type: "background" },
      { id: "no-type" },
      { id: "ok", type: "background" },
    ]);
    const { errors } = validateStyle(style);
    expect(errors.some(e => e.parsed?.type === "layer"
      && e.parsed.data.index === 0
      && e.parsed.data.key === ""
      && /object expected, null found/.test(e.parsed.data.message))).toBe(true);
    expect(errors.some(e => e.parsed?.type === "layer"
      && e.parsed.data.index === 1
      && e.parsed.data.key === "id")).toBe(true);
    expect(errors.some(e => e.parsed?.type === "layer"
      && e.parsed.data.index === 2
      && e.parsed.data.key === "type")).toBe(true);
    expect(errors.some(e => e.parsed?.type === "layer"
      && e.parsed.data.index === 2
      && e.parsed.data.key === "source")).toBe(true);
    expect(collectLayerErrors(errors, 0)[""].message).toContain("object expected, null found");
  });

  it("buildDirtyStyle 剔除结构性无效图层，同时保留并清理合法图层", () => {
    const style = makeStyle([
      null,
      { type: "background" },
      { id: "bad-type", type: 123 },
      { id: "good", type: "background", paint: { "background-color": 123 } },
    ]);
    const { validationErrors } = validateStyle(style);
    const dirty = buildDirtyStyle(style, validationErrors)!;
    expect(dirty).toBeTruthy();
    expect(dirty.layers.map(layer => layer.id)).toEqual(["good"]);
    expect((dirty.layers[0] as any).paint).not.toHaveProperty("background-color");
    // 原样式不变
    expect(style.layers).toHaveLength(4);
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

  it("validateStyle 报告畸形 sources 根字段与无效 source 条目", () => {
    for (const [label, style, pattern] of [
      ["null", { version: 8, id: "x", sources: null, layers: [{ id: "bg", type: "background" }] }, /^sources: object expected, null found$/],
      ["array", { version: 8, id: "x", sources: [], layers: [{ id: "bg", type: "background" }] }, /^sources: object expected, array found$/],
      ["missing", { version: 8, id: "x", layers: [{ id: "bg", type: "background" }] }, /^missing required property "sources"$/],
      ["primitive-entry", { version: 8, id: "x", sources: { bad: 123 }, layers: [{ id: "bg", type: "background" }] }, /^sources\.bad: object expected, number found$/],
      ["missing-type-entry", { version: 8, id: "x", sources: { bad: {} }, layers: [{ id: "bg", type: "background" }] }, /^sources\.bad: "type" is required$/],
    ] as Array<[string, any, RegExp]>) {
      const { errors, validationErrors } = validateStyle(ensureStyleValidity(style));
      expect(validationErrors.some(error => pattern.test(error.message)), label).toBe(true);
      expect(errors.some(error => pattern.test(error.message)), label).toBe(true);
    }
  });

  it("buildDirtyStyle 隔离畸形 source 条目并剔除引用它们的图层", () => {
    const style = makeStyle([
      { id: "bg", type: "background" },
      { id: "good-fill", type: "fill", source: "good" },
      { id: "bad-fill", type: "fill", source: "bad" },
      { id: "missing-fill", type: "fill", source: "missing" },
      { id: "no-source-fill", type: "fill" },
    ], {
      good: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
      bad: 123,
    });
    const { validationErrors } = validateStyle(style);
    const dirty = buildDirtyStyle(style, validationErrors)!;
    expect(dirty).toBeTruthy();
    expect(Object.keys(dirty.sources)).toEqual(["good"]);
    expect(dirty.layers.map(layer => layer.id)).toEqual(["bg", "good-fill"]);
    // 原始样式与原始 sources 保持不变
    expect((style.sources as any).bad).toBe(123);
    expect(style.layers.map(layer => layer.id)).toContain("bad-fill");
  });

  it("buildDirtyStyle 对 sources 根字段为 null/缺失/数组时回退为空对象并保留背景层", () => {
    for (const sources of [null, undefined, []]) {
      const raw: any = {
        version: 8,
        id: "x",
        layers: [
          { id: "bg", type: "background" },
          { id: "f", type: "fill", source: "s" },
        ],
      };
      if (sources !== undefined) raw.sources = sources;
      const style = ensureStyleValidity(raw);
      const { validationErrors } = validateStyle(style);
      const dirty = buildDirtyStyle(style, validationErrors)!;
      expect(dirty).toBeTruthy();
      expect(dirty.sources).toEqual({});
      expect(dirty.layers.map(layer => layer.id)).toEqual(["bg"]);
    }
  });

  it("buildDirtyStyle 不因 source id 含点号而误删其他 source", () => {
    const style = makeStyle([
      { id: "bg", type: "background" },
      { id: "bad-fill", type: "fill", source: "my.bad" },
      { id: "good-fill", type: "fill", source: "good" },
    ], {
      "my.bad": 42,
      good: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
    });
    const { validationErrors } = validateStyle(style);
    const dirty = buildDirtyStyle(style, validationErrors)!;
    expect(Object.keys(dirty.sources)).toEqual(["good"]);
    expect(dirty.layers.map(layer => layer.id)).toEqual(["bg", "good-fill"]);
  });

  it("validateStyle 报告根级 layers 为 null/对象/原始值/缺失，并保留原始值", () => {
    for (const [label, layers, pattern] of [
      ["null", null, /^layers: array expected, null found$/],
      ["object", { id: "bg" }, /^layers: array expected, object found$/],
      ["string", "bad", /^layers: array expected, string found$/],
      ["number", 123, /^layers: array expected, number found$/],
      ["missing", undefined, /^missing required property "layers"$/],
    ] as Array<[string, unknown, RegExp]>) {
      const raw: any = { version: 8, id: "bad-layers", sources: {} };
      if (layers !== undefined) raw.layers = layers;
      const style = ensureStyleValidity(raw);
      const { errors, validationErrors } = validateStyle(style);
      expect(validationErrors.some(error => pattern.test(error.message)), label).toBe(true);
      expect(errors.some(error => pattern.test(error.message)), label).toBe(true);
      expect(errors.every(error => error.parsed === undefined), label).toBe(true);
      if (layers === undefined) {
        expect(Object.prototype.hasOwnProperty.call(style, "layers")).toBe(false);
      } else {
        expect((style as any).layers).toEqual(layers);
      }
    }
  });


  it("buildDirtyStyle 剔除根级标量/数组字段错误并保留合法图层与原样式", () => {
    const goodSource = { type: "geojson", data: { type: "FeatureCollection", features: [] } };
    const raw: any = {
      version: 8,
      id: "bad-root-fields",
      name: { bad: true },
      center: ["bad", "bad"],
      zoom: "bad",
      bearing: "bad",
      pitch: null,
      glyphs: 123,
      sprite: [{ id: 123 }],
      sources: { good: goodSource },
      layers: [
        { id: "bg", type: "background" },
        { id: "good-fill", type: "fill", source: "good" },
      ],
    };
    const style = ensureStyleValidity(raw);
    const { validationErrors } = validateStyle(style);
    expect(validationErrors.length).toBeGreaterThan(0);
    const dirty = buildDirtyStyle(style, validationErrors)!;
    for (const key of ["name", "center", "zoom", "bearing", "pitch", "glyphs", "sprite"]) {
      expect(dirty).not.toHaveProperty(key);
    }
    expect(dirty.layers.map(layer => layer.id)).toEqual(["bg", "good-fill"]);
    expect(dirty.sources).toEqual({ good: goodSource });
    // 原样式保持不变
    expect(style.name).toEqual({ bad: true });
    expect(style.center).toEqual(["bad", "bad"]);
    expect(style.sprite).toEqual([{ id: 123 }]);
  });

  it("buildDirtyStyle 按实际拥有字段的根子对象清理 light/terrain/sky/transition/projection", () => {
    const goodSource = { type: "geojson", data: { type: "FeatureCollection", features: [] } };
    const raw: any = {
      version: 8,
      id: "bad-root-sections",
      center: ["bad", "bad"],
      light: { position: "bad", color: "#fff" },
      terrain: { source: 123, exaggeration: "bad" },
      sky: { "sky-color": 123, "horizon-color": "#fff" },
      transition: { duration: "bad", delay: 100 },
      projection: "bad",
      sources: { good: goodSource },
      layers: [{ id: "bg", type: "background" }],
    };
    const style = ensureStyleValidity(raw);
    const { validationErrors } = validateStyle(style);
    const dirty = buildDirtyStyle(style, validationErrors)!;
    for (const key of ["center", "light", "terrain", "sky", "transition", "projection"]) {
      expect(dirty).not.toHaveProperty(key);
    }
    expect(dirty.layers.map(layer => layer.id)).toEqual(["bg"]);
    expect(dirty.sources).toEqual({ good: goodSource });
    // 原样式中的错误值仍保留给校验与代码编辑器修复
    expect((style as any).light).toEqual({ position: "bad", color: "#fff" });
    expect((style as any).terrain).toEqual({ source: 123, exaggeration: "bad" });
  });

  it("buildDirtyStyle 只清理出错的根子对象，保留未出错的 light 等合法段", () => {
    const raw: any = {
      version: 8,
      id: "keep-good-section",
      light: { color: "#ffffff", intensity: 0.4 },
      sky: { "sky-color": 123 },
      sources: {},
      layers: [{ id: "bg", type: "background" }],
    };
    const style = ensureStyleValidity(raw);
    const { validationErrors } = validateStyle(style);
    const dirty = buildDirtyStyle(style, validationErrors)!;
    expect((dirty as any).light).toEqual({ color: "#ffffff", intensity: 0.4 });
    expect(dirty).not.toHaveProperty("sky");
  });

  it("buildDirtyStyle 对缺失/非法根级 version 统一预览为 8 并保留原始值", () => {
    const versions: Array<{ label: string; present: boolean; value?: unknown }> = [
      { label: "missing", present: false },
      { label: "null", present: true, value: null },
      { label: "string", present: true, value: "8" },
      { label: "number-9", present: true, value: 9 },
      { label: "object", present: true, value: { bad: 1 } },
    ];
    for (const { label, present, value } of versions) {
      const raw: any = {
        id: "bad-version",
        center: ["bad", "bad"],
        sources: {},
        layers: [{ id: "bg", type: "background" }],
      };
      if (present) raw.version = value;
      const style = ensureStyleValidity(raw);
      const { validationErrors } = validateStyle(style);
      expect(validationErrors.length, label).toBeGreaterThan(0);
      const dirty = buildDirtyStyle(style, validationErrors)!;
      expect(dirty.version, label).toBe(8);
      expect(dirty).not.toHaveProperty("center");
      expect(dirty.layers.map(layer => layer.id), label).toEqual(["bg"]);
      if (present) expect((style as any).version, label).toEqual(value);
      else expect(style, label).not.toHaveProperty("version");
    }
  });

  it("buildDirtyStyle 对根级 layers 畸形回退空数组并保留 sources", () => {
    const goodSource = { type: "geojson", data: { type: "FeatureCollection", features: [] } };
    for (const layers of [null, { id: "bg" }, "bad", 123, undefined]) {
      const raw: any = { version: 8, id: "bad-layers", sources: { good: goodSource } };
      if (layers !== undefined) raw.layers = layers;
      const style = ensureStyleValidity(raw);
      const { validationErrors } = validateStyle(style);
      const dirty = buildDirtyStyle(style, validationErrors)!;
      expect(dirty).toBeTruthy();
      expect(dirty.layers).toEqual([]);
      expect(dirty.sources).toEqual({ good: goodSource });
      // 原样式保持不变
      if (layers !== undefined) expect((style as any).layers).toEqual(layers);
    }
  });
});